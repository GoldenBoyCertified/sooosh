import { beforeEach, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { jobs } from "@/lib/db/schema"
import { refreshQuality } from "@/lib/jobs/quality-refresh"
import { scoreJob } from "@/lib/jobs/quality"

describe("recálculo diario del puntaje de calidad", () => {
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
  const add = (i: number, extra: Partial<typeof jobs.$inferInsert> = {}) =>
    db.insert(jobs).values({ sourceUrl: `https://x.test/${i}`, title: `Desarrollador ${i}`, company: "Acme", offer: { title: "x", description: ["d".repeat(450)], requirements: ["a"], responsibilities: ["b"] } as never, skills: ["node"], sourceKey: "greenhouse:acme", origin: "feed", postedAt: new Date().toISOString(), lastSeenAt: new Date().toISOString(), ...extra }).returning({ id: jobs.id })

  it("calcula lo que no tiene puntaje y la segunda pasada no escribe nada", async () => {
    await add(1); await add(2)
    const a = await refreshQuality(db)
    expect(a).toEqual({ checked: 2, changed: 2 })
    const rows = await db.select().from(jobs)
    for (const r of rows) {
      expect(r.quality).toBeGreaterThan(0)
      expect(r.qualityWhy?.length).toBeGreaterThan(0)
    }
    expect(await refreshQuality(db)).toEqual({ checked: 2, changed: 0 })
  })
  it("el puntaje baja cuando la oferta envejece (la frescura) y deja el resto igual", async () => {
    const [{ id }] = await add(1)
    await refreshQuality(db)
    const before = (await db.select().from(jobs).where(eq(jobs.id, id)))[0]!.quality!
    const r = await refreshQuality(db, Date.now() + 100 * 86_400_000)
    expect(r.changed).toBe(1)
    expect((await db.select().from(jobs).where(eq(jobs.id, id)))[0]!.quality!).toBeLessThan(before)
  })
  it("coincide con scoreJob y no toca lo cerrado ni el resto de las columnas", async () => {
    const [{ id }] = await add(1)
    await add(2, { status: "cerrada" })
    await refreshQuality(db)
    const r = (await db.select().from(jobs).where(eq(jobs.id, id)))[0]!
    expect(r.quality).toBe(scoreJob({ ...r, apply: null, offer: r.offer as never }).score)
    expect(r.status).toBe("activa")
    expect((await db.select().from(jobs).where(eq(jobs.status, "cerrada")))[0]!.quality).toBeNull()
  })
})
