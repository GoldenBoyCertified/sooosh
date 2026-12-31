import { beforeEach, describe, expect, it } from "vitest"
import { createTestDb } from "@/lib/db/testing"
import type { Db } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import { searchJobs } from "@/lib/jobs/search"
import { qualitySignal, QUALITY_ORDER } from "@/lib/jobs/quality"

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()

describe("orden por calidad en el buscador (etapa 2)", () => {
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
  const add = (n: string, quality: number | null, h: number, family = "desarrollo", origin = "feed") =>
    db.insert(jobs).values({ sourceUrl: `https://x.test/${n}`, title: n, company: "Acme", regions: ["CO"], country: "CO", offer: { title: n } as never, origin, sourceKey: "greenhouse:acme", roleFamily: family, quality, postedAt: hoursAgo(h) })
  const titles = async (p: Partial<Parameters<typeof searchJobs>[1]> = {}) => (await searchJobs(db, { region: "CO", area: "todas", limit: 20, offset: 0, ...p } as never)).jobs.map((j) => j.title)

  it("el interruptor está encendido", () => expect(QUALITY_ORDER).toBe(true))

  it("las de «poca información» van al final; el resto sigue por fecha; sin puntaje cuenta como normal", async () => {
    await add("A-pobre-reciente", 20, 1)
    await add("B-buena-1h-despues", 80, 2)
    await add("C-sin-puntaje", null, 3)
    await add("D-normal", 55, 4)
    await add("E-pobre-mas-vieja", 10, 5)
    expect(await titles()).toEqual(["B-buena-1h-despues", "C-sin-puntaje", "D-normal", "A-pobre-reciente", "E-pobre-mas-vieja"])
  })
  it("los cargos de interés siguen mandando; la calidad ordena dentro de cada grupo", async () => {
    await add("diseno-pobre", 20, 1, "diseno-digital")
    await add("diseno-bueno", 80, 3, "diseno-digital")
    await add("dev-bueno", 80, 2)
    expect(await titles({ preferFamilies: ["diseno-digital"], offset: undefined })).toEqual(["diseno-bueno", "diseno-pobre", "dev-bueno"])
  })
  it("lo cargado por Sooosh (manual, ya revisado por una persona) nunca baja aunque su puntaje sea bajo", async () => {
    await add("curada-reciente", 10, 1, "desarrollo", "manual")
    await add("feed-buena", 80, 2)
    expect(await titles()).toEqual(["curada-reciente", "feed-buena"])
  })
  it("la señal visible: completa desde 70, poca información bajo 40, nada en medio; la bolsa de talento no es «poca información»", () => {
    expect(qualitySignal(70, "Dev")).toBe("complete")
    expect(qualitySignal(69, "Dev")).toBeNull()
    expect(qualitySignal(40, "Dev")).toBeNull()
    expect(qualitySignal(39, "Dev")).toBe("poor")
    expect(qualitySignal(10, "Data Community")).toBeNull()
    expect(qualitySignal(null, "Dev")).toBeNull()
    expect(qualitySignal(undefined, "Dev")).toBeNull()
  })
})
