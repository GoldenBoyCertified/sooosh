import { describe, expect, it, vi } from "vitest"
import { eq } from "drizzle-orm"
import { jobs } from "@/lib/db/schema"
import { createTestDb } from "@/lib/db/testing"

vi.mock("@/lib/sources/adapters/getonboard", () => ({
  fetchGetOnBoard: async () => ({
    complete: true,
    jobs: ["Product Designer", "Vendedor de tienda"].map((title, i) => ({ sourceName: "getonboard", externalId: String(i), url: `https://example.com/jobs/${i}`, title, sourceKey: "getonboard", company: "Acme", countries: ["CO"], description: "Descripción del cargo." })),
  }),
}))

describe("solo entran ofertas del sector", () => {
  it("la sincronización guarda la de diseño y descarta la de tienda", async () => {
    const { syncGetOnBoard } = await import("@/lib/sources/sync")
    const db = await createTestDb()
    // `jobs` real usa pgvector (no disponible en PGlite): versión con TODAS las columnas que lee y escribe `ingest` (el vector, como texto).
    await (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client.exec(`create table public.jobs (
      id uuid primary key default gen_random_uuid(), source_url text not null unique, source_name text not null default 'manual', title text not null, company text, location_text text,
      country text, regions text[] not null default '{}', work_mode text, remote_scope text, employment_type text, seniority text, language text, offer jsonb not null,
      skills text[] not null default '{}', posted_at timestamptz, valid_through timestamptz, apply jsonb, salary jsonb, source_key text, external_id text, last_seen_at timestamptz,
      dedupe_key text, role_family text, is_tech boolean not null default false, origin text not null default 'manual', status text not null default 'activa', hidden_reason text, hidden_at timestamptz, quality smallint, quality_why text[], embedding text, link_checked_at timestamptz, link_strikes smallint not null default 0,
      created_at timestamptz not null default now(), updated_at timestamptz not null default now())`)
    const report = await syncGetOnBoard(db)
    expect(report).toMatchObject({ outOfScope: 1, created: 1 })
    expect((await db.select({ t: jobs.title }).from(jobs).where(eq(jobs.status, "activa"))).map((r) => r.t)).toEqual(["Product Designer"])
  })
})
