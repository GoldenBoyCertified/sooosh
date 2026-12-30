import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { PER_SITE, verifyJobs } from "@/lib/sources/verify"
import type { Verdict } from "@/lib/tracking/liveness"

type Client = { exec: (q: string) => Promise<unknown>; query: <T>(q: string, p?: unknown[]) => Promise<{ rows: T[] }> }
const dead: Verdict = { state: "dead", reason: "404" }
const alive: Verdict = { state: "alive", reason: "ok" }
const unknown: Verdict = { state: "unknown", reason: "login" }

describe("verificación automática de ofertas", () => {
  let db: Db
  let client: Client
  const add = (url: string, o: { age?: number; status?: string; strikes?: number; checked?: string | null; dedupe?: string; source?: string } = {}) =>
    client.query<{ id: string }>(
      `insert into public.jobs (source_url, title, status, posted_at, link_strikes, link_checked_at, dedupe_key, source_key) values ($1, 'Diseñador', $2, now() - make_interval(days => $3), $4, ${o.checked ? `'${o.checked}'` : "null"}, $5, $6) returning id`,
      [url, o.status ?? "activa", o.age ?? 20, o.strikes ?? 0, o.dedupe ?? url, o.source ?? null],
    ).then((r) => r.rows[0].id)
  const status = async (id: string) => (await client.query<{ status: string; link_strikes: number; link_checked_at: string | null }>("select status, link_strikes, link_checked_at from public.jobs where id = $1", [id])).rows[0]
  const run = (probe: (u: string) => Promise<Verdict>) => verifyJobs(db, { probe, sleep: async () => {} })

  beforeEach(async () => {
    db = await createTestDb()
    client = (db as unknown as { $client: Client }).$client
    await client.exec("create table public.jobs (id uuid primary key default gen_random_uuid(), source_url text not null unique, title text not null, status text not null default 'activa', posted_at timestamptz, created_at timestamptz not null default now(), apply jsonb, dedupe_key text, source_key text, embedding text, link_checked_at timestamptz, link_strikes smallint not null default 0)")
  })

  it("una señal de cierre no basta: la primera suma un aviso y la segunda cierra", async () => {
    const id = await add("https://empresa.com/jobs/1")
    await run(async () => dead)
    expect(await status(id)).toMatchObject({ status: "activa", link_strikes: 1 })
    await client.exec("update public.jobs set link_checked_at = now() - interval '7 days'")
    await run(async () => dead)
    expect(await status(id)).toMatchObject({ status: "cerrada", link_strikes: 2 })
  })
  it("si la propia página declara que venció, cierra a la primera", async () => {
    const id = await add("https://empresa.com/jobs/2")
    await run(async () => ({ ...dead, declared: true }))
    expect((await status(id)).status).toBe("cerrada")
  })
  it("una oferta abierta reinicia los avisos; «no se pudo verificar» no cambia nada salvo la fecha", async () => {
    const a = await add("https://empresa.com/jobs/3", { strikes: 1 })
    const b = await add("https://otra.com/jobs/4", { strikes: 1 })
    await run(async (u) => (u.includes("empresa") ? alive : unknown))
    expect(await status(a)).toMatchObject({ status: "activa", link_strikes: 0 })
    expect(await status(b)).toMatchObject({ status: "activa", link_strikes: 1 })
    expect((await status(b)).link_checked_at).not.toBeNull()
  })
  it("no revisa las nuevas, las ya revisadas hace poco, ni LinkedIn e Indeed", async () => {
    const seen: string[] = []
    await add("https://empresa.com/jobs/5", { age: 2 })
    await add("https://empresa.com/jobs/6", { checked: new Date().toISOString() })
    await add("https://www.linkedin.com/jobs/view/123")
    await add("https://co.indeed.com/viewjob?jk=1")
    await add("https://empresa.com/jobs/7")
    const s = await run(async (u) => (seen.push(u), alive))
    expect(seen).toEqual(["https://empresa.com/jobs/7"])
    expect(s.skippedSites).toBe(2)
  })
  it("limita lo que revisa por sitio en cada corrida y revisa las que cerraron una copia, aunque sean nuevas", async () => {
    for (let i = 0; i < PER_SITE + 5; i++) await add(`https://empresa.com/jobs/a${i}`)
    const seen: string[] = []
    await run(async (u) => (seen.push(u), alive))
    expect(seen).toHaveLength(PER_SITE)
    await client.exec("delete from public.jobs")
    await add("https://x.com/jobs/viejo", { status: "cerrada", age: 40, dedupe: "d1" })
    await add("https://x.com/jobs/nuevo", { age: 1, dedupe: "d1" })
    const seen2: string[] = []
    await run(async (u) => (seen2.push(u), alive))
    expect(seen2).toEqual(["https://x.com/jobs/nuevo"])
  })
  it("los portales se revisan desde los 2 días y cada 3; el resto, desde los 7 y cada 6", async () => {
    const portalJoven = await add("https://www.magneto365.com/co/empleos/a-1", { age: 3, source: "portal:magneto" })
    const portalNuevo = await add("https://www.magneto365.com/co/empleos/b-2", { age: 1, source: "portal:magneto" })
    const otroJoven = await add("https://empresa.com/jobs/3", { age: 3, source: "greenhouse:acme" })
    const seen: string[] = []
    await run(async (u) => (seen.push(u), alive))
    expect(seen).toContain("https://www.magneto365.com/co/empleos/a-1")
    expect(seen).not.toContain("https://www.magneto365.com/co/empleos/b-2")
    expect(seen).not.toContain("https://empresa.com/jobs/3")
    expect((await status(portalJoven)).link_checked_at).not.toBeNull()
    expect((await status(portalNuevo)).link_checked_at).toBeNull()
    expect((await status(otroJoven)).link_checked_at).toBeNull()
  })
})
