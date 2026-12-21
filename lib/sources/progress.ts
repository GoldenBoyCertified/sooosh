import { sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { listCatalog } from "./catalog"

/**
 * Avance REAL de la corrida de ofertas, para la barra lateral. «Corriendo» = el candado `sync` está vigente. Fuentes hechas = filas de `sync_runs` terminadas
 * desde que se tomó el candado; fuentes que faltan = las activas que ya tocan por su cadencia y aún no se leyeron en esta corrida (así, las que se omiten por
 * no tocar no cuentan). Tras la última fuente quedan el vencimiento y los vectores: se muestra «Terminando» al 95 %.
 * Se consulta solo mientras la corrida está en su ventana (docs/DESIGN-SYSTEM.md, `NextSync`); son tres consultas pequeñas.
 */
export type SyncProgress = { running: boolean; percent: number; done: number; total: number; label: string }

const LOCK_TTL_MINUTES = 90 // el de `acquireLock`
const SLACK_MINUTES = 20 // el de `isDue`
const IDLE: SyncProgress = { running: false, percent: 0, done: 0, total: 0, label: "" }

/** Cadencia por defecto (horas) de una fuente cuando el catálogo no fija otra: las de `TARGETS` en `schedule.ts`. */
const defaultHours = (key: string) => (key === "getonboard" ? 3 : key === "companies" ? 6 : 12)

/** Pura (se prueba): cuenta hechas y pendientes y arma el texto. */
export function progressOf(done: string[], pending: { key: string; name: string }[]): SyncProgress {
  const total = done.length + pending.length
  if (pending.length === 0) return { running: true, percent: 95, done: total, total, label: "Terminando: vencimiento y vectores" }
  return { running: true, percent: Math.min(90, Math.round((done.length / total) * 90)), done: done.length, total, label: `Leyendo ${pending[0].name}` }
}

export async function syncProgress(db: Db): Promise<SyncProgress> {
  const lock = await db.execute(sql`select locked_until from public.sync_locks where name = 'sync' and locked_until > now()`)
  const lockRows = (Array.isArray(lock) ? lock : ((lock as { rows?: unknown[] }).rows ?? [])) as { locked_until: string | Date }[]
  if (lockRows.length === 0) return IDLE
  const until = new Date(lockRows[0].locked_until).getTime()
  const start = new Date(until - LOCK_TTL_MINUTES * 60_000).toISOString()
  const [doneRes, lastRes, catalog] = await Promise.all([
    db.execute(sql`select distinct target from public.sync_runs where finished_at >= ${start}`),
    db.execute(sql`select target, max(finished_at) as at from public.sync_runs where ok group by target`),
    listCatalog(db),
  ])
  const rows = <T>(r: unknown) => (Array.isArray(r) ? r : ((r as { rows?: unknown[] }).rows ?? [])) as T[]
  const done = rows<{ target: string }>(doneRes).map((r) => r.target)
  const last = new Map(rows<{ target: string; at: string | Date }>(lastRes).map((r) => [r.target, new Date(r.at).getTime()]))
  const now = Date.now()
  const pending = catalog
    .filter((c) => c.active && !done.includes(c.key))
    .filter((c) => now - (last.get(c.key) ?? 0) >= (c.cadenceHours ?? defaultHours(c.key)) * 3_600_000 - SLACK_MINUTES * 60_000)
    .map((c) => ({ key: c.key, name: c.name }))
  return progressOf(done, pending)
}
