import { describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { createTestDb } from "@/lib/db/testing"
import { jobs } from "@/lib/db/schema"
import { ingest, MASS_CLOSE_MIN, type IngestItem } from "@/lib/sources/ingest"
import { externalToDraft } from "@/lib/sources/normalize"
import type { ExternalJob } from "@/lib/sources/types"

/** Auditoría 1-ene-2027, I7 (cierre en masa en fuentes chicas) e I8 (lo oculto no reaparece desde otra fuente). */

const ext = (i: number, over: Partial<ExternalJob> = {}): ExternalJob => ({
  sourceKey: "greenhouse:acme", sourceName: "greenhouse", externalId: String(i), url: `https://boards.example.com/acme/jobs/${i}`, title: `Desarrollador Backend ${i}`, company: "Acme",
  locationText: "Bogotá, Colombia", countries: ["CO"], description: "• 3 años con Node.js\n• SQL y Docker\nTrabajo híbrido en Bogotá.", ...over,
})
const items = (list: ExternalJob[]): IngestItem[] => list.map((e) => { const n = externalToDraft(e)!; return { draft: n.draft, dedupe: n.dedupe, externalId: e.externalId } })
const newDb = async () => {
  const db = await createTestDb()
  await (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client.exec(`create table public.jobs (
      id uuid primary key default gen_random_uuid(), source_url text not null unique, source_name text not null default 'manual', title text not null, company text, location_text text,
      country text, regions text[] not null default '{}', work_mode text, remote_scope text, employment_type text, seniority text, language text, offer jsonb not null,
      skills text[] not null default '{}', posted_at timestamptz, valid_through timestamptz, apply jsonb, salary jsonb, source_key text, external_id text, last_seen_at timestamptz,
      dedupe_key text, role_family text, is_tech boolean not null default false, origin text not null default 'manual', status text not null default 'activa', hidden_reason text, hidden_at timestamptz, quality smallint, quality_why text[], embedding text, link_checked_at timestamptz, link_strikes smallint not null default 0,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now())`)
  return db
}
const T1 = new Date("2026-12-01T00:00:00Z")
const T2 = new Date("2026-12-02T00:00:00Z")
const active = async (db: Awaited<ReturnType<typeof newDb>>) => (await db.select().from(jobs).where(eq(jobs.status, "activa"))).length

describe("I7 · el freno de cierre en masa también protege a las fuentes chicas", () => {
  it("una fuente de 8 ofertas leída a medias (1 de 8) no cierra las 7 restantes", async () => {
    const db = await newDb()
    await ingest(db, "greenhouse:acme", items([1, 2, 3, 4, 5, 6, 7, 8].map((i) => ext(i))), { closeMissing: true, startedAt: T1 })
    const r = await ingest(db, "greenhouse:acme", items([ext(1)]), { closeMissing: true, startedAt: T2 })
    expect(r.closed).toBe(0)
    expect(r.closeSkipped).toBe(7)
    expect(await active(db)).toBe(8)
  })
  it("una empresa chica que de verdad cierra 1 de 3 ofertas sí se actualiza", async () => {
    const db = await newDb()
    await ingest(db, "greenhouse:acme", items([1, 2, 3].map((i) => ext(i))), { closeMissing: true, startedAt: T1 })
    const r = await ingest(db, "greenhouse:acme", items([ext(1), ext(2)]), { closeMissing: true, startedAt: T2 })
    expect(r.closed).toBe(1)
    expect(r.closeSkipped).toBeUndefined()
  })
  it("cerrar menos del 80 % en una fuente mediana sigue funcionando", async () => {
    const db = await newDb()
    await ingest(db, "greenhouse:acme", items(Array.from({ length: 10 }, (_, i) => ext(i))), { closeMissing: true, startedAt: T1 })
    const r = await ingest(db, "greenhouse:acme", items(Array.from({ length: 6 }, (_, i) => ext(i))), { closeMissing: true, startedAt: T2 })
    expect(r.closed).toBe(4)
  })
  it("el mínimo es chico pero no trivial", () => {
    expect(MASS_CLOSE_MIN).toBeGreaterThanOrEqual(3)
    expect(MASS_CLOSE_MIN).toBeLessThanOrEqual(5)
  })
})

describe("I8 · lo que la persona ocultó no reaparece desde otra fuente", () => {
  const portal = ext(1, { sourceKey: "portal:magneto", sourceName: "magneto", url: "https://www.magneto365.com/co/empleos/dev-backend-1" })
  it("la misma oferta oculta llega de otro portal: se descarta como duplicada", async () => {
    const db = await newDb()
    await ingest(db, "portal:magneto", items([portal]), { closeMissing: false, startedAt: T1 })
    await db.update(jobs).set({ status: "oculta" })
    const r = await ingest(db, "portal:luk", items([ext(1, { sourceKey: "portal:luk", url: "https://www.takealuk.com/job_offers/dev-backend-1" })]), { closeMissing: false, startedAt: T2 })
    expect(r.created).toBe(0)
    expect(r.duplicates).toBe(1)
    expect((await db.select().from(jobs)).length).toBe(1)
  })
  it("si la mejor fuente (tablero de la empresa) trae la oculta, la mejora pero sigue oculta", async () => {
    const db = await newDb()
    await ingest(db, "portal:magneto", items([portal]), { closeMissing: false, startedAt: T1 })
    await db.update(jobs).set({ status: "oculta" })
    await ingest(db, "greenhouse:acme", items([ext(1)]), { closeMissing: false, startedAt: T2 })
    const rows = await db.select().from(jobs)
    expect(rows).toHaveLength(1)
    expect(rows[0].status).toBe("oculta")
    expect(rows[0].sourceKey).toBe("greenhouse:acme")
  })
  it("una oferta CERRADA (no oculta) sí puede volver a entrar por otra fuente", async () => {
    const db = await newDb()
    await ingest(db, "portal:magneto", items([portal]), { closeMissing: false, startedAt: T1 })
    await db.update(jobs).set({ status: "cerrada" })
    const r = await ingest(db, "greenhouse:acme", items([ext(1)]), { closeMissing: false, startedAt: T2 })
    expect(r.created).toBe(1)
  })
})
