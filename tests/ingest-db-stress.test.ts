import { beforeEach, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { createTestDb } from "@/lib/db/testing"
import type { Db } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import { ingest, MASS_CLOSE_MIN, type IngestItem } from "@/lib/sources/ingest"
import { externalToDraft } from "@/lib/sources/normalize"
import type { ExternalJob } from "@/lib/sources/types"

const ext = (i: number, over: Partial<ExternalJob> = {}): ExternalJob => ({
  sourceKey: "greenhouse:acme", sourceName: "greenhouse", externalId: String(i), url: `https://boards.example.com/acme/jobs/${i}`, title: `Desarrollador Backend ${i}`, company: "Acme",
  locationText: "Bogotá, Colombia", countries: ["CO"], description: "• 3 años con Node.js\n• SQL y Docker\nTrabajo híbrido en Bogotá.", ...over,
})
const items = (list: ExternalJob[]): IngestItem[] => list.map((e) => { const n = externalToDraft(e)!; return { draft: n.draft, dedupe: n.dedupe, externalId: e.externalId } })
const run = (db: Db, list: IngestItem[], closeMissing: boolean, at = new Date(), keepOpen?: string[]) => ingest(db, "greenhouse:acme", list, { closeMissing, startedAt: at, keepOpen })
const count = async (db: Db, status: string) => (await db.select().from(jobs).where(eq(jobs.status, status))).length

describe("ingest: pruebas de fuerza con base de datos", () => {
  let db: Db
  beforeEach(async () => {
    db = await createTestDb()
    // `jobs` real usa pgvector (no disponible en PGlite): misma tabla con el vector como texto.
    await (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client.exec(`create table public.jobs (
      id uuid primary key default gen_random_uuid(), source_url text not null unique, source_name text not null default 'manual', title text not null, company text, location_text text,
      country text, regions text[] not null default '{}', work_mode text, remote_scope text, employment_type text, seniority text, language text, offer jsonb not null,
      skills text[] not null default '{}', posted_at timestamptz, valid_through timestamptz, apply jsonb, salary jsonb, source_key text, external_id text, last_seen_at timestamptz,
      dedupe_key text, role_family text, is_tech boolean not null default false, origin text not null default 'manual', status text not null default 'activa', hidden_reason text, hidden_at timestamptz, quality smallint, quality_why text[], embedding text, link_checked_at timestamptz, link_strikes smallint not null default 0,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now())`)
  })

  it("1.200 ofertas de una vez y repetir la lectura 3 veces no duplica nada", async () => {
    const list = items(Array.from({ length: 1200 }, (_, i) => ext(i, { title: `Desarrollador Backend ${i}` })))
    const a = await run(db, list, true, new Date())
    expect(a.created).toBe(1200)
    for (let k = 0; k < 3; k++) {
      const r = await run(db, list, true, new Date(Date.now() + (k + 1) * 1000))
      expect(r.created).toBe(0)
      expect(r.updated).toBe(1200)
    }
    expect(await count(db, "activa")).toBe(1200)
  }, 120_000)

  it("lecturas simultáneas de la misma fuente no duplican ni se pisan", async () => {
    const list = items(Array.from({ length: 300 }, (_, i) => ext(i)))
    await Promise.all([run(db, list, false), run(db, list, false), run(db, list, false)])
    expect((await db.select().from(jobs)).length).toBe(300)
  }, 120_000)

  it("la misma dirección repetida con rastreadores distintos es UNA oferta", async () => {
    const list = items([ext(1, { url: "https://boards.example.com/acme/jobs/1?utm_source=a" }), ext(1, { url: "https://boards.example.com/acme/jobs/1?utm_source=b#x" }), ext(1)])
    await run(db, list, false)
    expect((await db.select().from(jobs)).length).toBe(1)
  })

  it("lo que ya no aparece se cierra, lo que reaparece se reactiva y lo oculto sigue oculto", async () => {
    const t0 = new Date("2026-12-01T00:00:00Z")
    await run(db, items([ext(1), ext(2), ext(3)]), true, t0)
    await db.update(jobs).set({ status: "oculta" }).where(eq(jobs.externalId, "3"))
    const r = await run(db, items([ext(1), ext(3)]), true, new Date("2026-12-02T00:00:00Z"))
    expect(r.closed).toBe(1)
    expect((await db.select().from(jobs).where(eq(jobs.externalId, "2")))[0].status).toBe("cerrada")
    expect((await db.select().from(jobs).where(eq(jobs.externalId, "3")))[0].status).toBe("oculta")
    await run(db, items([ext(1), ext(2)]), true, new Date("2026-12-03T00:00:00Z"))
    expect((await db.select().from(jobs).where(eq(jobs.externalId, "2")))[0].status).toBe("activa")
  })

  it("una lectura vacía nunca cierra nada", async () => {
    await run(db, items(Array.from({ length: 20 }, (_, i) => ext(i))), true, new Date("2026-12-01T00:00:00Z"))
    const r = await run(db, [], true, new Date("2026-12-02T00:00:00Z"))
    expect(r.closed).toBe(0)
    expect(await count(db, "activa")).toBe(20)
  })

  it("FRENO: si una lectura «completa» cerraría casi todo de golpe, no cierra (fallo de lectura, no ofertas que desaparecen)", async () => {
    await run(db, items(Array.from({ length: 40 }, (_, i) => ext(i))), true, new Date("2026-12-01T00:00:00Z"))
    const r = await run(db, items([ext(0), ext(1)]), true, new Date("2026-12-02T00:00:00Z"))
    expect(r.closed).toBe(0)
    expect(r.closeSkipped).toBe(38)
    expect(await count(db, "activa")).toBe(40)
  })

  it("el freno no estorba a los cierres normales (pocos o menos del 80 %)", async () => {
    await run(db, items(Array.from({ length: 40 }, (_, i) => ext(i))), true, new Date("2026-12-01T00:00:00Z"))
    const r = await run(db, items(Array.from({ length: 20 }, (_, i) => ext(i))), true, new Date("2026-12-02T00:00:00Z"))
    expect(r.closed).toBe(20)
    expect(MASS_CLOSE_MIN).toBeGreaterThan(1)
  })

  it("lo que la fuente trajo pero no se pudo guardar (datos inválidos) no se cierra por error", async () => {
    await run(db, items([ext(1), ext(2), ext(3)]), true, new Date("2026-12-01T00:00:00Z"))
    const keep = ["https://boards.example.com/acme/jobs/3"]
    const r = await run(db, items([ext(1), ext(2)]), true, new Date("2026-12-02T00:00:00Z"), keep)
    expect(r.closed).toBe(0)
    expect(await count(db, "activa")).toBe(3)
  })

  it("la misma oferta que ya llegó de otra fuente se descarta como duplicada", async () => {
    await ingest(db, "lever:acme", items([ext(1, { sourceKey: "lever:acme", url: "https://jobs.lever.co/acme/1", title: "Desarrollador Backend" })]), { closeMissing: false, startedAt: new Date() })
    const r = await run(db, items([ext(9, { title: "Desarrollador Backend" })]), false)
    expect(r.duplicates).toBe(1)
    expect(r.created).toBe(0)
  })

  it("si la misma oferta llega primero de un portal y luego de la empresa, queda UNA copia: la de la empresa, en la misma fila", async () => {
    await ingest(db, "portal:magneto", items([ext(9, { title: "Desarrollador Backend" })]), { closeMissing: false, startedAt: new Date() }) // portal: calidad 1
    const idBefore = (await db.select({ id: jobs.id }).from(jobs))[0]
    const r = await ingest(db, "greenhouse:acme", items([ext(1, { sourceKey: "greenhouse:acme", url: "https://boards.greenhouse.io/acme/jobs/1", title: "Desarrollador Backend" })]), { closeMissing: false, startedAt: new Date() })
    expect(r.duplicates).toBe(0)
    expect(r.updated).toBe(1)
    const rows = (await db.select({ id: jobs.id, source_key: jobs.sourceKey, status: jobs.status }).from(jobs))
    expect(rows).toHaveLength(1)
    expect(rows[0].id).toBe(idBefore.id)
    expect(rows[0].source_key).toBe("greenhouse:acme")
    expect(rows[0].status).toBe("activa")
  })

  it("al revés (primero la empresa, luego el portal) la copia de la empresa se conserva", async () => {
    await ingest(db, "greenhouse:acme", items([ext(1, { sourceKey: "greenhouse:acme", url: "https://boards.greenhouse.io/acme/jobs/1", title: "Desarrollador Backend" })]), { closeMissing: false, startedAt: new Date() })
    const r = await ingest(db, "portal:magneto", items([ext(9, { title: "Desarrollador Backend" })]), { closeMissing: false, startedAt: new Date() })
    expect(r.duplicates).toBe(1)
    expect((await db.select({ source_key: jobs.sourceKey }).from(jobs))).toEqual([{ source_key: "greenhouse:acme" }])
  })

  it("C++, C# y C son tres puestos distintos y no se tapan entre sí", async () => {
    const r = await run(db, items([ext(1, { title: "Desarrollador C++" }), ext(2, { title: "Desarrollador C#" }), ext(3, { title: "Desarrollador C" })]), false)
    expect(r.created).toBe(3)
  })
})

describe("empresas con tablero propio: sin tope de 45 días (Wompi, 30-dic-2026)", () => {
  it("la regla de antigüedad no aplica a tableros de empresas ni a Buk, pero sí a portales y remotas", async () => {
    const { ignoresAgeCap, MAX_POSTED_DAYS } = await import("@/lib/sources/ingest")
    for (const k of ["greenhouse:acme", "lever:acme", "ashby:x", "portal:buk"]) expect(ignoresAgeCap(k), k).toBe(true)
    for (const k of ["portal:magneto", "portal:luk", "portal:empresas", "remote:remotive", "getonboard", null, undefined]) expect(ignoresAgeCap(k), String(k)).toBe(false)
    expect(MAX_POSTED_DAYS).toBe(45)
  })
  it("una oferta de tablero publicada hace 100 días se guarda; la misma en un portal no", async () => {
    const db = await createTestDb()
    await (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client.exec(`create table public.jobs (
      id uuid primary key default gen_random_uuid(), source_url text not null unique, source_name text not null default 'manual', title text not null, company text, location_text text,
      country text, regions text[] not null default '{}', work_mode text, remote_scope text, employment_type text, seniority text, language text, offer jsonb not null,
      skills text[] not null default '{}', posted_at timestamptz, valid_through timestamptz, apply jsonb, salary jsonb, source_key text, external_id text, last_seen_at timestamptz,
      dedupe_key text, role_family text, is_tech boolean not null default false, origin text not null default 'manual', status text not null default 'activa', hidden_reason text, hidden_at timestamptz, quality smallint, quality_why text[], embedding text, link_checked_at timestamptz, link_strikes smallint not null default 0,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now())`)
    const old = new Date(Date.now() - 100 * 86_400_000).toISOString()
    const a = await ingest(db, "greenhouse:acme", items([ext(1, { postedAt: old })]), { closeMissing: false, startedAt: new Date() })
    const b = await ingest(db, "portal:magneto", items([ext(2, { postedAt: old, title: "Desarrollador Frontend" })]), { closeMissing: false, startedAt: new Date() })
    expect(a.created).toBe(1)
    expect(b.created).toBe(0)
  })
})
