import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { createTestDb } from "@/lib/db/testing"
import { jobs } from "@/lib/db/schema"
import { assertPublic, isPrivateAddress, OfferError } from "@/lib/offer/fetch-url"
import { ingest, type IngestItem } from "@/lib/sources/ingest"
import { externalToDraft, safeIso } from "@/lib/sources/normalize"
import type { ExternalJob } from "@/lib/sources/types"

/** Regresiones de la auditoría del 1-ene-2027 (docs/QA/AUDITORIA-INGESTA-2027-01-01.md): I1, I2 e I3. */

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

describe("I1 · una fecha inválida no tumba la fuente", () => {
  it.each(["no es fecha", "30/12/2026", "2026-13-45", "", "0000-00-00", "9999-01-01"])("safeIso(%j) no devuelve basura", (v) => {
    const r = safeIso(v)
    if (r !== undefined) expect(new Date(r).getUTCFullYear()).toBeLessThan(2101)
    expect(safeIso("no es fecha")).toBeUndefined()
    expect(safeIso("2026-13-45")).toBeUndefined()
    expect(safeIso("9999-01-01")).toBeUndefined()
  })
  it("respeta fechas buenas", () => {
    expect(safeIso("2026-12-30")).toBe("2026-12-30")
    expect(safeIso("2026-02-30")).toBeUndefined()
    expect(safeIso("2026-12-30T10:00:00-05:00")).toBe("2026-12-30T15:00:00.000Z")
  })
  it("la normalización descarta la fecha mala pero conserva la oferta", () => {
    const n = externalToDraft(ext(1, { postedAt: "30/12/2026x", validThrough: "mañana" }))!
    expect(n.draft.postedAt).toBeUndefined()
    expect(n.draft.validThrough).toBeUndefined()
  })
  it("una fuente con fechas basura guarda TODAS sus ofertas", async () => {
    const db = await newDb()
    const r = await ingest(db, "greenhouse:acme", items([ext(1), ext(2, { postedAt: "no es fecha", validThrough: "2026-13-45" }), ext(3)]), { closeMissing: false, startedAt: new Date() })
    expect(r.created).toBe(3)
    expect((await db.select().from(jobs)).length).toBe(3)
  })
  it("si un dato se escapa de la normalización, solo esa oferta se descarta", async () => {
    const db = await newDb()
    const list = items([ext(1), ext(2), ext(3)])
    list[1].draft.postedAt = "no es fecha" // salta la normalización a propósito
    const r = await ingest(db, "greenhouse:acme", list, { closeMissing: false, startedAt: new Date() })
    expect(r.created).toBe(2)
    expect(r.rejected).toBe(1)
    expect(r.rejectedSample).toContain("/jobs/2")
    expect((await db.select().from(jobs)).length).toBe(2)
  })
  it("si la base rechaza TODO, la fuente informa error (no un falso «ok»)", async () => {
    const db = await newDb()
    const list = items([ext(1), ext(2)])
    for (const it of list) it.draft.postedAt = "no es fecha"
    await expect(ingest(db, "greenhouse:acme", list, { closeMissing: false, startedAt: new Date() })).rejects.toThrow(/rechazó todas/)
  })
})

describe("I2 · SSRF: direcciones que esconden la red local", () => {
  const blocked = [
    "127.0.0.1", "10.0.0.1", "192.168.1.1", "172.16.0.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "100.127.255.255", "198.18.0.1", "192.0.0.5", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fc00::1", "fd12::1", "fe80::1", "fec0::1", "ff02::1",
    "::ffff:127.0.0.1", "::ffff:7f00:1", "::ffff:a00:1", "::ffff:c0a8:1", "::ffff:a9fe:a9fe", "0:0:0:0:0:ffff:7f00:1", "::127.0.0.1", "64:ff9b::7f00:1", "2002:7f00:1::1", "::ffff:100.64.0.1",
  ]
  const allowed = ["93.184.216.34", "8.8.8.8", "172.32.0.1", "100.63.255.255", "100.128.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8", "::ffff:808:808", "2001:4860:4860::8888"]
  it.each(blocked)("%s es privada", (ip) => expect(isPrivateAddress(ip)).toBe(true))
  it.each(allowed)("%s es pública", (ip) => expect(isPrivateAddress(ip)).toBe(false))
  it.each(["http://[::ffff:127.0.0.1]/", "http://[::ffff:10.0.0.1]/", "http://100.64.0.1/", "http://[::ffff:a9fe:a9fe]/", "http://[fec0::1]/", "http://[::ffff:c0a8:1]/", "http://0x7f.1/", "http://2130706433/"])("%s se rechaza como enlace", async (u) => {
    await expect(assertPublic(new URL(u), async () => ["93.184.216.34"])).rejects.toBeInstanceOf(OfferError)
  })
  it("un nombre que resuelve a una dirección escondida se rechaza", async () => {
    await expect(assertPublic(new URL("https://ejemplo.com/"), async () => ["::ffff:7f00:1"])).rejects.toBeInstanceOf(OfferError)
  })
})

describe("I3 · el workflow de sync no lee Workday desde GitHub", () => {
  it("el paso «Leer fuentes» lleva --runner=cloud", () => {
    const yml = readFileSync(path.join(process.cwd(), ".github/workflows/sync.yml"), "utf8")
    const line = yml.split("\n").find((l) => /pnpm sync --phase=fetch/.test(l))
    expect(line).toBeDefined()
    expect(line).toContain("--runner=cloud")
  })
  it("las fuentes «home» se omiten con runner cloud", async () => {
    const { TARGETS } = await import("@/lib/sources/schedule")
    const home = TARGETS.filter((t) => t.runner === "home").map((t) => t.id)
    expect(home).toContain("workday")
  })
})
