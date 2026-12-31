import { beforeEach, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { createTestDb } from "@/lib/db/testing"
import type { Db } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import { ingest, type IngestItem } from "@/lib/sources/ingest"
import { externalToDraft } from "@/lib/sources/normalize"
import type { ExternalJob } from "@/lib/sources/types"
import { QUALITY_FUNNEL } from "@/lib/jobs/quality"

const RICH = "• 3 años con Node.js\n• SQL y Docker\n• Inglés intermedio\nResponsabilidades:\n• Diseñar APIs\n• Escribir pruebas\n" + "Trabajo híbrido en Bogotá, con un equipo de producto. ".repeat(10)
const ext = (i: number, over: Partial<ExternalJob> = {}): ExternalJob => ({
  sourceKey: "portal:luk", sourceName: "luk", externalId: String(i), url: `https://luk.example.com/jobs/${i}`, title: `Desarrollador Backend ${i}`, company: "Acme",
  locationText: "Bogotá, Colombia", countries: ["CO"], description: RICH, postedAt: new Date().toISOString(), ...over,
})
const items = (list: ExternalJob[]): IngestItem[] => list.map((e) => { const n = externalToDraft(e)!; return { draft: n.draft, dedupe: n.dedupe, externalId: e.externalId } })
const run = (db: Db, list: ExternalJob[]) => ingest(db, "portal:luk", items(list), { closeMissing: false, startedAt: new Date() })
const empty = (i: number, over: Partial<ExternalJob> = {}) => ext(i, { company: undefined, description: "Se necesita desarrollador.", postedAt: new Date(Date.now() - 44 * 86_400_000).toISOString(), ...over })

describe("embudo de calidad en la ingesta (etapa 3)", () => {
  let db: Db
  beforeEach(async () => {
    db = await createTestDb()
        await (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client.exec(`create table public.jobs (
      id uuid primary key default gen_random_uuid(), source_url text not null unique, source_name text not null default 'manual', title text not null, company text, location_text text,
      country text, regions text[] not null default '{}', work_mode text, remote_scope text, employment_type text, seniority text, language text, offer jsonb not null,
      skills text[] not null default '{}', posted_at timestamptz, valid_through timestamptz, apply jsonb, salary jsonb, source_key text, external_id text, last_seen_at timestamptz,
      dedupe_key text, role_family text, is_tech boolean not null default false, origin text not null default 'manual', status text not null default 'activa', hidden_reason text, hidden_at timestamptz, quality smallint, quality_why text[], embedding text, link_checked_at timestamptz, link_strikes smallint not null default 0,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now())`)
  })

  it("el interruptor está encendido", () => expect(QUALITY_FUNNEL).toBe(true))

  it("guarda la oferta buena con su puntaje y las señales", async () => {
    const r = await run(db, [ext(1)])
    expect(r.created).toBe(1)
    const row = (await db.select().from(jobs))[0]!
    expect(row.quality).toBeGreaterThanOrEqual(40)
    expect(row.qualityWhy?.length).toBeGreaterThan(0)
  })

  it("una oferta NUEVA casi sin contenido no entra, se cuenta y deja un ejemplo con su motivo", async () => {
    const r = await run(db, [empty(1), ext(2)])
    expect(r.created).toBe(1)
    expect(r.lowQuality).toBe(1)
    expect(r.lowQualitySample?.[0]).toContain("puntos")
    expect(await db.select().from(jobs)).toHaveLength(1)
  })

  it("lo que ya estaba guardado NO se descarta aunque hoy puntúe bajo: se actualiza", async () => {
    await db.insert(jobs).values({ sourceUrl: empty(1).url, sourceName: "luk", title: "Desarrollador Backend 1", offer: { title: "x" } as never, sourceKey: "portal:luk", origin: "feed" })
    const r = await run(db, [empty(1)])
    expect(r.lowQuality ?? 0).toBe(0)
    expect(r.updated).toBe(1)
    expect(await db.select().from(jobs)).toHaveLength(1)
  })

  it("una bolsa de talento entra siempre (lleva su marca, no se descarta)", async () => {
    const r = await run(db, [empty(1, { title: "Backend Talent Community" })])
    expect(r.created).toBe(1)
    expect(r.lowQuality ?? 0).toBe(0)
    expect((await db.select().from(jobs).where(eq(jobs.sourceUrl, empty(1).url)))[0]).toBeTruthy()
  })
})
