import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { API_POLICY } from "@/lib/auth/api-policy"
import { getAccountResume, parseAccountResume, saveAccountResume } from "@/lib/profile/resume-account"
import { cvSchema } from "@/lib/schemas/cv"

const ana = "11111111-1111-4111-8111-111111111111"
const luis = "22222222-2222-4222-8222-222222222222"
type Client = { exec: (q: string) => Promise<unknown> }

describe("perfil de «Your resume» guardado en la cuenta", () => {
  let db: Db
  beforeEach(async () => {
    db = await createTestDb()
    const client = (db as unknown as { $client: Client }).$client
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    for (const f of ["0016_accounts.sql", "0021_profile_city.sql", "0034_profile_resume.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    for (const [id, n] of [[ana, "Ana"], [luis, "Luis"]]) await client.exec(`insert into public.profiles (id, name, country, role_interests) values ('${id}', '${n}', 'CO', '{Diseñador}')`)
  })

  it("guarda todo el formulario (grupos de titulares y descripciones del resumen incluidos) y cada persona ve solo el suyo", async () => {
    const cv = cvSchema.parse({ header: { fullName: "Ana", taglines: ["Producto"], taglineGroups: [["Diseño"], ["Producto"]], taglineGroupNames: ["Diseño", "Producto"], taglineActive: 1 }, summary: "Largo", summaryGroups: ["Corto", "Largo"], summaryGroupNames: ["Corto", "Largo"], summaryActive: 1, certifications: [{ name: "Curso UX" }] })
    expect(await getAccountResume(db, ana)).toBeNull()
    expect(await saveAccountResume(db, ana, { cv, updatedAt: "2026-12-03T22:00:00.000Z" })).toBe(true)
    expect(await getAccountResume(db, ana)).toEqual({ cv, updatedAt: "2026-12-03T22:00:00.000Z" })
    expect(await getAccountResume(db, luis)).toBeNull()
  })
  it("lo inválido no se guarda y la ruta es de sesión", () => {
    expect(parseAccountResume({ cv: { header: {} }, updatedAt: "ayer" })).toBeNull()
    expect(parseAccountResume(null)).toBeNull()
    expect(API_POLICY.find((p) => p.route === "/api/resume")?.access).toBe("sesion")
  })
})
