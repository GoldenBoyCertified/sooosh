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
    for (const f of ["0016_accounts.sql", "0021_profile_city.sql", "0034_profile_resume.sql", "0035_profile_resume_size.sql", "0036_profile_extension_prefs.sql", "0037_profile_salary_expectation.sql", "0039_profile_stories.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    for (const [id, n] of [[ana, "Ana"], [luis, "Luis"]]) await client.exec(`insert into public.profiles (id, name, country, role_interests) values ('${id}', '${n}', 'CO', '{Diseñador}')`)
  })

  it("guarda todo el formulario (grupos de titulares y descripciones del resumen incluidos) y cada persona ve solo el suyo", async () => {
    const cv = cvSchema.parse({ header: { fullName: "Ana", taglines: ["Producto"], taglineGroups: [["Diseño"], ["Producto"]], taglineGroupNames: ["Diseño", "Producto"], taglineActive: 1 }, summary: "Largo", summaryGroups: ["Corto", "Largo"], summaryGroupNames: ["Corto", "Largo"], summaryActive: 1, certifications: [{ name: "Curso UX" }] })
    expect(await getAccountResume(db, ana)).toBeNull()
    expect(await saveAccountResume(db, ana, { cv, updatedAt: "2026-12-03T22:00:00.000Z" })).toBe(true)
    expect(await getAccountResume(db, ana)).toEqual({ cv, updatedAt: "2026-12-03T22:00:00.000Z" })
    expect(await getAccountResume(db, luis)).toBeNull()
  })
  it("guarda la experiencia con su grupo: id, empresa global, descripción del grupo y descripción de cada cargo", async () => {
    const exp = { company: "Ueno bank", role: "Senior", startDate: "2025", bullets: ["Hice algo."], description: "Banca digital.", groupId: "g1", groupName: "ITTI", groupDescription: "Empresa tecnológica." }
    const cv = cvSchema.parse({ header: { fullName: "Ana" }, experience: [exp, { ...exp, company: "Monchis", role: "Semi" }] })
    expect(await saveAccountResume(db, ana, { cv, updatedAt: "2026-12-04T00:00:00.000Z" })).toBe(true)
    expect((await getAccountResume(db, ana))?.cv.experience).toEqual(cv.experience)
  })
  it("guarda descripciones muy extensas: 6 de 10.000 caracteres y el resto del CV", async () => {
    const long = (n: number) => `Descripción ${n}. ` + "palabra ".repeat(1400).trim()
    const groups = [1, 2, 3, 4, 5, 6].map((n) => long(n).slice(0, 10_000))
    const cv = cvSchema.parse({ header: { fullName: "Ana" }, summary: groups[0], summaryGroups: groups, summaryActive: 0 })
    expect(await saveAccountResume(db, ana, { cv, updatedAt: "2026-12-04T00:00:00.000Z" })).toBe(true)
    expect((await getAccountResume(db, ana))?.cv.summaryGroups).toEqual(groups)
    expect(cvSchema.safeParse({ header: { fullName: "Ana" }, summary: "x".repeat(10_001) }).success).toBe(false)
  })
  it("lo inválido no se guarda y la ruta es de sesión", () => {
    expect(parseAccountResume({ cv: { header: {} }, updatedAt: "ayer" })).toBeNull()
    expect(parseAccountResume(null)).toBeNull()
    expect(API_POLICY.find((p) => p.route === "/api/resume")?.access).toBe("sesion")
  })
})
