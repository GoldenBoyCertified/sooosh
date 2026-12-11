import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { getExtensionPrefs, saveExtensionPrefs } from "@/lib/extension/prefs-account"

const ana = "11111111-1111-4111-8111-111111111111"
const luis = "22222222-2222-4222-8222-222222222222"
type Client = { exec: (q: string) => Promise<unknown> }

describe("preferencias de la extensión de formularios guardadas en la cuenta", () => {
  let db: Db
  let client: Client
  beforeEach(async () => {
    db = await createTestDb()
    client = (db as unknown as { $client: Client }).$client
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    for (const f of ["0016_accounts.sql", "0021_profile_city.sql", "0034_profile_resume.sql", "0035_profile_resume_size.sql", "0036_profile_extension_prefs.sql", "0037_profile_salary_expectation.sql", "0039_profile_stories.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    for (const [id, n] of [[ana, "Ana"], [luis, "Luis"]]) await client.exec(`insert into public.profiles (id, name, country, role_interests) values ('${id}', '${n}', 'CO', '{Diseñador}')`)
  })

  it("sin nada guardado todo está apagado", async () => {
    expect(await getExtensionPrefs(db, ana)).toEqual({ showSend: false, autoAccept: false, englishLevel: null, github: null })
  })
  it("guarda y lee las de cada persona; no se mezclan", async () => {
    expect(await saveExtensionPrefs(db, ana, { showSend: true, autoAccept: false })).toBe(true)
    expect(await getExtensionPrefs(db, ana)).toEqual({ showSend: true, autoAccept: false, englishLevel: null, github: null })
    expect(await getExtensionPrefs(db, luis)).toEqual({ showSend: false, autoAccept: false, englishLevel: null, github: null })
  })
  it("sin perfil donde guardar devuelve false", async () => {
    expect(await saveExtensionPrefs(db, "33333333-3333-4333-8333-333333333333", { showSend: true, autoAccept: true })).toBe(false)
  })
  it("la base rechaza un valor enorme (tope de tamaño)", async () => {
    await expect(client.exec(`update public.profiles set extension_prefs = '{"x":"${"a".repeat(3000)}"}' where id = '${ana}'`)).rejects.toThrow()
  })
})
