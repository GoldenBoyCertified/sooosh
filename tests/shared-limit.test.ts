import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { purgeRateLimits, sharedHit } from "@/lib/auth/shared-limit"

type Client = { exec: (q: string) => Promise<unknown>; query: <T>(q: string) => Promise<{ rows: T[] }> }

describe("límite de peticiones compartido entre instancias", () => {
  let db: Db
  let client: Client
  beforeEach(async () => {
    db = await createTestDb()
    client = (db as unknown as { $client: Client }).$client
    await client.exec("create table public.rate_limits (key text not null, window_start timestamptz not null, n integer not null default 1, primary key (key, window_start))")
  })

  it("deja pasar hasta el máximo y bloquea después, con el tiempo de espera", async () => {
    for (let i = 0; i < 3; i++) expect((await sharedHit("u1:pesada", 3, db)).ok).toBe(true)
    const r = await sharedHit("u1:pesada", 3, db)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.retryAfterSeconds).toBeGreaterThanOrEqual(1)
    expect(r.ok === false && r.retryAfterSeconds <= 60).toBe(true)
  })

  it("cada clave cuenta aparte", async () => {
    for (let i = 0; i < 3; i++) await sharedHit("a", 3, db)
    expect((await sharedHit("a", 3, db)).ok).toBe(false)
    expect((await sharedHit("b", 3, db)).ok).toBe(true)
  })

  it("si la base falla, no bloquea a nadie", async () => {
    await client.exec("drop table public.rate_limits")
    expect((await sharedHit("x", 1, db)).ok).toBe(true)
  })

  it("la limpieza borra los contadores de más de una hora", async () => {
    await client.exec("insert into public.rate_limits (key, window_start, n) values ('viejo', now() - interval '2 hours', 5), ('nuevo', now(), 1)")
    await purgeRateLimits(db)
    const keys = (await client.query<{ key: string }>("select key from public.rate_limits")).rows.map((r) => r.key)
    expect(keys).toEqual(["nuevo"])
  })
})
