import { desc, gte } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { syncRuns } from "@/lib/db/schema"
import { listCatalog } from "./catalog"

/** Registro de las actualizaciones de ofertas (vista «Registros»): cada lectura de una fuente es un paso y las que ocurren seguidas forman una corrida. */
export type RunStep = { id: string; target: string; name: string; startedAt: string; finishedAt: string; ms: number; ok: boolean; fetched: number; created: number; updated: number; closed: number; error: string | null; msPerOffer: number | null }
export type RunGroup = { startedAt: string; finishedAt: string; ms: number; steps: RunStep[]; ok: boolean; failed: number; fetched: number; created: number; updated: number; closed: number }

/** Cuánto se conserva el registro (Juan, 21-dic-2026): lo anterior se borra en cada corrida, para no llenar la base de datos con lo que ya no sirve. */
export const RUN_LOG_DAYS = 15

const GAP_MS = 15 * 60_000 // entre una fuente y la siguiente de la misma corrida pasan segundos; más de esto ya es otra corrida

type Row = { id: string; target: string; startedAt: string; finishedAt: string | null; ok: boolean; fetched: number; created: number; updated: number; closed: number; error: string | null }

/** Pura (se prueba): agrupa en corridas, la más nueva primero, y calcula la duración y el tiempo por oferta de cada paso. */
export function groupRuns(rows: Row[], names: Map<string, string>): RunGroup[] {
  const steps: RunStep[] = rows
    .filter((r) => r.finishedAt)
    .map((r) => {
      const ms = Math.max(0, new Date(r.finishedAt!).getTime() - new Date(r.startedAt).getTime())
      return { id: r.id, target: r.target, name: names.get(r.target) ?? r.target, startedAt: r.startedAt, finishedAt: r.finishedAt!, ms, ok: r.ok, fetched: r.fetched, created: r.created, updated: r.updated, closed: r.closed, error: r.error, msPerOffer: r.fetched > 0 ? Math.round(ms / r.fetched) : null }
    })
    .sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime())
  const groups: RunStep[][] = []
  let lastEnd = -Infinity
  for (const s of steps) {
    if (new Date(s.startedAt).getTime() - lastEnd > GAP_MS) groups.push([])
    groups[groups.length - 1].push(s)
    lastEnd = Math.max(lastEnd, new Date(s.finishedAt).getTime())
  }
  return groups
    .map((g): RunGroup => {
      const start = g[0].startedAt
      const end = g.reduce((m, s) => (s.finishedAt > m ? s.finishedAt : m), g[0].finishedAt)
      const sum = (k: "fetched" | "created" | "updated" | "closed") => g.reduce((n, s) => n + s[k], 0)
      const failed = g.filter((s) => !s.ok).length
      return { startedAt: start, finishedAt: end, ms: new Date(end).getTime() - new Date(start).getTime(), steps: g, ok: failed === 0, failed, fetched: sum("fetched"), created: sum("created"), updated: sum("updated"), closed: sum("closed") }
    })
    .reverse()
}

export async function listRunLog(db: Db, days = RUN_LOG_DAYS): Promise<RunGroup[]> {
  const since = new Date(Date.now() - days * 86_400_000).toISOString()
  const [rows, catalog] = await Promise.all([
    db.select().from(syncRuns).where(gte(syncRuns.startedAt, since)).orderBy(desc(syncRuns.startedAt)).limit(400),
    listCatalog(db),
  ])
  return groupRuns(rows, new Map(catalog.map((c) => [c.key, c.name])))
}

/** «850 ms», «12 s», «3 min 20 s». */
export function durationText(ms: number): string {
  if (ms < 1000) return `${ms} ms`
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s} s`
  return `${Math.floor(s / 60)} min ${s % 60} s`
}
