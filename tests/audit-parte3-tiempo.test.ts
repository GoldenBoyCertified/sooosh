import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { createTestDb } from "@/lib/db/testing"
import { verifyJobs, VERIFY_MINUTES } from "@/lib/sources/verify"

/** Auditoría 1-ene-2027, I4: el job de sync se cortaba a los 45 min y «Evaluar alertas» iba después de la verificación larga. */

describe("I4 · presupuesto de tiempo de la verificación", () => {
  const setup = async () => {
    const db = await createTestDb()
    const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client
    await client.exec("create table public.jobs (id uuid primary key default gen_random_uuid(), source_url text not null unique, title text not null, status text not null default 'activa', posted_at timestamptz, created_at timestamptz not null default now(), apply jsonb, dedupe_key text, source_key text, embedding text, link_checked_at timestamptz, link_strikes smallint not null default 0)")
    for (let i = 0; i < 5; i++) await client.exec(`insert into public.jobs (source_url, title, posted_at) values ('https://empresa.com/jobs/${i}', 'Diseñador', now() - interval '20 days')`)
    return db
  }
  it("con el tiempo agotado no revisa nada (y lo pendiente queda para la siguiente corrida)", async () => {
    const db = await setup()
    const r = await verifyJobs(db, { probe: async () => ({ state: "alive", reason: "ok" }), sleep: async () => {}, minutes: 0 })
    expect(r.checked).toBe(0)
  })
  it("con tiempo suficiente revisa todo", async () => {
    const db = await setup()
    const r = await verifyJobs(db, { probe: async () => ({ state: "alive", reason: "ok" }), sleep: async () => {} })
    expect(r.checked).toBe(5)
  })
  it("el presupuesto por defecto deja margen dentro de los 45 minutos de la tarea", () => {
    expect(VERIFY_MINUTES).toBeGreaterThan(0)
    expect(VERIFY_MINUTES).toBeLessThanOrEqual(15)
  })
})

describe("I4 · orden de los pasos del workflow", () => {
  const yml = readFileSync(path.join(process.cwd(), ".github/workflows/sync.yml"), "utf8")
  const at = (re: RegExp) => yml.search(re)
  it("las alertas se evalúan antes de verificar", () => {
    expect(at(/--phase=alerts/)).toBeGreaterThan(0)
    expect(at(/--phase=alerts/)).toBeLessThan(at(/--phase=verify/))
  })
  it("leer fuentes va primero y revisar salud al final", () => {
    expect(at(/--phase=fetch/)).toBeLessThan(at(/--phase=alerts/))
    expect(at(/pnpm sync --check/)).toBeGreaterThan(at(/--phase=verify/))
  })
})
