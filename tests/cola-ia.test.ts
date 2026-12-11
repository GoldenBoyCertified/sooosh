import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { dropClosedFromQueue, nextPending, queueDepth } from "@/lib/enrich/queue"
import { drainByRules } from "@/lib/enrich/rules"
import { offerSchema } from "@/lib/schemas/offer"
import { expireStale } from "@/lib/sources/expire"

type Client = { exec: (q: string) => Promise<unknown>; query: <T>(q: string, p?: unknown[]) => Promise<{ rows: T[] }> }

const TEXTO_RICO = ["Empresa busca analista de datos para su área comercial.", "Funciones:", "- Construir tableros de ventas", "- Automatizar reportes", "Requisitos:", "- 2 años de experiencia con SQL", "- Excel avanzado", "Postula con nosotros y crece con la empresa en un equipo de primer nivel."].join("\n")

describe("cola de IA contra una base real (PGlite)", () => {
  let db: Db
  let c: Client
  const offer = JSON.stringify(offerSchema.parse({ title: "Analista", language: "es", requirements: [], responsibilities: [], niceToHave: [] }))
  let n = 0
  async function job(o: { status?: string; country?: string; tech?: boolean; queue?: "pendiente" | "hecho"; text?: string; at?: string; source?: string; seen?: string; posted?: string }) {
    n++
    const r = await c.query<{ id: string }>(
      `insert into public.jobs (title, source_url, country, is_tech, status, offer, source_key, last_seen_at, posted_at) values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9) returning id`,
      [`Oferta ${n}`, `https://x.co/${n}`, o.country ?? "CO", o.tech ?? false, o.status ?? "activa", offer, o.source ?? "portal:x", o.seen ?? null, o.posted ?? null],
    )
    const id = r.rows[0].id
    if (o.queue) await c.query(`insert into public.job_enrichment (job_id, content_hash, text, status, queued_at) values ($1,'h',$2,$3, coalesce($4::timestamptz, now()))`, [id, o.text ?? "x".repeat(300), o.queue, o.at ?? null])
    return id
  }
  beforeEach(async () => {
    db = await createTestDb()
    c = (db as unknown as { $client: Client }).$client
    // `jobs` real usa pgvector (no disponible en PGlite): versión mínima con las columnas que leen estas funciones (el vector, como texto).
    await c.exec(`create table public.jobs (id uuid primary key default gen_random_uuid(), title text not null, source_url text not null unique, country text, is_tech boolean not null default false, status text not null default 'activa', offer jsonb not null, source_key text, last_seen_at timestamptz, posted_at timestamptz, valid_through timestamptz, created_at timestamptz not null default now(), embedding text, skills text[] not null default '{}')`)
    await c.exec(readFileSync(path.join(process.cwd(), "db/migrations/0009_job_enrichment.sql"), "utf8"))
    await c.exec("create table if not exists public.alert_matches (id uuid primary key default gen_random_uuid(), alert_id uuid not null, job_id uuid not null)")
  })

  it("solo toma ofertas ACTIVAS y prioriza tecnología, luego CO, MX y ES, luego lo más reciente", async () => {
    const cerrada = await job({ status: "cerrada", queue: "pendiente", tech: true, country: "CO" })
    const otra = await job({ queue: "pendiente", country: "AR", at: "2026-11-29T10:00:00Z" })
    const coViejo = await job({ queue: "pendiente", country: "CO", at: "2026-11-20T10:00:00Z" })
    const mxNuevo = await job({ queue: "pendiente", country: "MX", at: "2026-11-28T10:00:00Z" })
    const techAr = await job({ queue: "pendiente", country: "AR", tech: true })
    const hecho = await job({ queue: "hecho" })
    const orden = (await nextPending(db, 10)).map((r) => r.jobId)
    expect(orden).toEqual([techAr, mxNuevo, coViejo, otra])
    expect(orden).not.toContain(cerrada)
    expect(orden).not.toContain(hecho)
  })

  it("la profundidad de la cola cuenta solo las activas (una cerrada no dispara el aviso)", async () => {
    for (let i = 0; i < 3; i++) await job({ queue: "pendiente" })
    for (let i = 0; i < 600; i++) await job({ status: "cerrada", queue: "pendiente" })
    const d = await queueDepth(db)
    expect(d.pending).toBe(3)
    expect(d.alert).toBe(false)
  })

  it("saca de la cola lo que se cerró esperando y no toca lo demás", async () => {
    const cerrada = await job({ status: "cerrada", queue: "pendiente" })
    const activa = await job({ queue: "pendiente" })
    expect(await dropClosedFromQueue(db)).toBe(1)
    const estado = async (id: string) => (await c.query<{ status: string; text: string | null }>(`select status, text from public.job_enrichment where job_id=$1`, [id])).rows[0]
    expect(await estado(cerrada)).toEqual({ status: "omitido", text: null })
    expect((await estado(activa)).status).toBe("pendiente")
    expect(await dropClosedFromQueue(db)).toBe(0)
  })

  it("las reglas vacían la cola sin modelo: estructuran lo que tiene estructura y dejan el resto", async () => {
    const rica = await job({ queue: "pendiente", text: TEXTO_RICO })
    const corrida = await job({ queue: "pendiente", text: "Texto corrido sin ninguna estructura. ".repeat(12) })
    const r = await drainByRules(db)
    expect(r).toEqual({ checked: 2, resolved: 1 })
    const fila = (await c.query<{ status: string; text: string | null; offer: { requirements: string[]; responsibilities: string[] } }>(`select e.status, e.text, j.offer from public.job_enrichment e join public.jobs j on j.id=e.job_id where e.job_id=$1`, [rica])).rows[0]
    expect(fila.status).toBe("hecho")
    expect(fila.text).toBeNull() // el texto original se borra al terminar
    expect(fila.offer.requirements).toEqual(["2 años de experiencia con SQL", "Excel avanzado"])
    expect(fila.offer.responsibilities).toEqual(["Construir tableros de ventas", "Automatizar reportes"])
    expect((await c.query<{ status: string }>(`select status from public.job_enrichment where job_id=$1`, [corrida])).rows[0].status).toBe("pendiente")
  })

  it("en seco no escribe nada", async () => {
    const rica = await job({ queue: "pendiente", text: TEXTO_RICO })
    expect(await drainByRules(db, 100, true)).toEqual({ checked: 1, resolved: 1 })
    expect((await c.query<{ status: string }>(`select status from public.job_enrichment where job_id=$1`, [rica])).rows[0].status).toBe("pendiente")
  })

  it("caducidad: una fuente caída (10 días sin verse) cierra sus ofertas; las remotas, portales y manuales siguen sus propias reglas", async () => {
    const hace = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString()
    const viejaDeFuente = await job({ source: "greenhouse:acme", seen: hace(11) })
    const frescaDeFuente = await job({ source: "greenhouse:acme", seen: hace(2) })
    const manual = await job({ source: undefined as unknown as string, seen: hace(40) })
    const portalReciente = await job({ source: "portal:x", seen: hace(40), posted: hace(5) })
    const portalAntiguo = await job({ source: "portal:x", seen: hace(1), posted: hace(70) })
    await c.query(`update public.jobs set source_key = null where id = $1`, [manual])
    const cerradaVieja = await job({ source: "greenhouse:acme", seen: hace(31) })
    const cerradaReciente = await job({ source: "greenhouse:acme", seen: hace(12) })
    await c.query(`update public.jobs set status = 'cerrada' where id = any($1)`, [[cerradaVieja, cerradaReciente]])
    const oculta = await job({ source: "greenhouse:acme", seen: hace(90) })
    await c.query(`update public.jobs set status = 'oculta' where id = $1`, [oculta])
    const r = await expireStale(db)
    expect(r).toMatchObject({ fuentes: 1, portales: 1, borradas: 1 })
    const existe = async (id: string) => (await c.query(`select 1 from public.jobs where id=$1`, [id])).rows.length === 1
    expect(await existe(cerradaVieja)).toBe(false) // cerrada hace más de 30 días: se borra
    expect(await existe(cerradaReciente)).toBe(true)
    expect(await existe(oculta)).toBe(true) // lo que la persona ocultó no se toca
    const st = async (id: string) => (await c.query<{ status: string }>(`select status from public.jobs where id=$1`, [id])).rows[0].status
    expect(await st(viejaDeFuente)).toBe("cerrada")
    expect(await st(frescaDeFuente)).toBe("activa")
    expect(await st(manual)).toBe("activa") // cargadas a mano: nunca caducan por «no verse»
    expect(await st(portalReciente)).toBe("activa")
    expect(await st(portalAntiguo)).toBe("cerrada")
  })
})
