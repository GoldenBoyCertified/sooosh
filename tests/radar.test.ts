import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { runRadar } from "@/lib/alerts/radar"
import { listNotifications } from "@/lib/alerts/notifications"

const ana = "11111111-1111-4111-8111-111111111111"
const luis = "22222222-2222-4222-8222-222222222222"
type Client = { exec: (q: string) => Promise<unknown>; query: <T>(q: string, p?: unknown[]) => Promise<{ rows: T[] }> }

describe("radar de empresas", () => {
  let db: Db
  let client: Client
  let acme: string
  let globex: string
  const T0 = new Date("2026-12-21T12:00:00.000Z")
  const addJob = (key: string, title: string, o: { status?: string; createdAt?: Date } = {}) =>
    client.query(`insert into public.jobs (title, source_key, status, created_at) values ($1, $2, $3, $4)`, [title, key, o.status ?? "activa", (o.createdAt ?? new Date(T0.getTime() - 3_600_000)).toISOString()])

  beforeEach(async () => {
    db = await createTestDb()
    client = (db as unknown as { $client: Client }).$client
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    // Dobles mínimos: la tabla real de ofertas usa pgvector y la de empresas depende de ella.
    await client.exec("create table public.jobs (id uuid primary key default gen_random_uuid(), title text not null, source_key text, status text not null default 'activa', created_at timestamptz not null default now())")
    await client.exec("create table public.source_companies (id uuid primary key default gen_random_uuid(), ats text not null, token text not null, name text)")
    await client.exec("create table public.company_candidates (id uuid primary key default gen_random_uuid(), name text not null, status text not null default 'descubierta', ats text, token text)")
    for (const f of ["0016_accounts.sql", "0020_alerts_notifications.sql", "0045_followed_companies.sql", "0049_push_subscriptions.sql", "0052_radar_empresas.sql", "0056_followed_candidates.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    acme = (await client.query<{ id: string }>("insert into public.source_companies (ats, token, name) values ('greenhouse', 'acme', 'Acme') returning id")).rows[0].id
    globex = (await client.query<{ id: string }>("insert into public.source_companies (ats, token, name) values ('lever', 'globex', 'Globex') returning id")).rows[0].id
    // Ana sigue Acme desde hace un día; Luis sigue Globex.
    await client.exec(`insert into public.followed_companies (user_id, company_id, radar_at) values ('${ana}', '${acme}', '${new Date(T0.getTime() - 86_400_000).toISOString()}')`)
    await client.exec(`insert into public.followed_companies (user_id, company_id, radar_at) values ('${luis}', '${globex}', '${new Date(T0.getTime() - 86_400_000).toISOString()}')`)
  })

  it("avisa solo de ofertas activas nuevas de las empresas que sigues", async () => {
    await addJob("greenhouse:acme", "Diseñador/a de producto")
    await addJob("greenhouse:acme", "Analista de datos")
    await addJob("greenhouse:acme", "Cerrada", { status: "cerrada" })
    await addJob("greenhouse:acme", "Vieja", { createdAt: new Date(T0.getTime() - 3 * 86_400_000) })
    await addJob("lever:otra", "De otra empresa")
    const s = await runRadar(db, T0)
    expect(s).toEqual({ follows: 2, notifications: 1, opened: 0 })
    const [n] = await listNotifications(db, ana)
    expect(n).toMatchObject({ kind: "empresa_nueva", title: "Acme publicó 2 ofertas nuevas" })
    expect(n.body).toContain("Diseñador/a de producto")
    expect(n.body).not.toContain("Cerrada")
    expect(n.body).not.toContain("Vieja")
    expect(await listNotifications(db, luis)).toHaveLength(0)
  })

  it("no repite el aviso en la pasada siguiente ni avisa de lo que ya vio", async () => {
    await addJob("greenhouse:acme", "Una")
    await runRadar(db, T0)
    const again = await runRadar(db, new Date(T0.getTime() + 3 * 3_600_000))
    expect(again.notifications).toBe(0)
    expect(await listNotifications(db, ana)).toHaveLength(1)
    await addJob("greenhouse:acme", "Otra", { createdAt: new Date(T0.getTime() + 4 * 3_600_000) })
    expect((await runRadar(db, new Date(T0.getTime() + 5 * 3_600_000))).notifications).toBe(1)
  })

  it("una empresa recién seguida no avisa de lo anterior", async () => {
    await addJob("lever:globex", "Anterior a seguirla", { createdAt: new Date(T0.getTime() - 5 * 86_400_000) })
    expect((await runRadar(db, T0)).notifications).toBe(0)
  })

  it("campana del directorio: avisa una sola vez cuando la empresa abre tablero y la pasa a las que sigues", async () => {
    const ca = (await client.query<{ id: string }>("insert into public.company_candidates (name, status) values ('Banco Ejemplo', 'ats_detectado') returning id")).rows[0].id
    await client.exec(`insert into public.followed_candidates (user_id, candidate_id) values ('${ana}', '${ca}')`)
    expect((await runRadar(db, T0)).opened).toBe(0) // aún sin tablero: no avisa
    await client.exec("insert into public.source_companies (ats, token, name) values ('ashby', 'bancoejemplo', 'Banco Ejemplo')")
    await client.exec(`update public.company_candidates set status = 'activa', ats = 'ashby', token = 'bancoejemplo' where id = '${ca}'`)
    expect((await runRadar(db, T0)).opened).toBe(1)
    expect((await runRadar(db, T0)).opened).toBe(0) // la marca se borró: no repite
    const mine = await listNotifications(db, ana)
    expect(JSON.stringify(mine)).toContain("Banco Ejemplo ya publica ofertas")
    const follows = await client.query<{ n: number }>(`select count(*)::int n from public.followed_companies where user_id = '${ana}'`)
    expect(follows.rows[0].n).toBe(2)
  })
})
