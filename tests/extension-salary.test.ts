import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { parseAccountSalary, parseAccountSalaryRequest, salaryForExtension, toStoredSalary } from "@/lib/extension/salary"
import { getAccountSalary, saveAccountSalary } from "@/lib/extension/salary-account"

const ok = { amount: 8000000, currency: "COP", period: "monthly", basis: "net" }

describe("expectativa salarial de la cuenta (lectura y petición)", () => {
  it("sin nada guardado está apagada y vacía", () => {
    expect(parseAccountSalary(null)).toEqual({ enabled: false, salary: null })
    expect(parseAccountSalary({ enabled: true })).toEqual({ enabled: false, salary: null }) // «activada» sin cifra no cuenta
  })
  it("lee lo guardado", () => {
    expect(parseAccountSalary({ enabled: true, ...ok })).toEqual({ enabled: true, salary: ok })
    expect(parseAccountSalary({ enabled: false, ...ok })).toEqual({ enabled: false, salary: ok })
  })
  it("la petición exige un booleano y, si se activa, una expectativa válida", () => {
    expect(parseAccountSalaryRequest({ enabled: true, salary: ok })).toEqual({ enabled: true, salary: ok })
    expect(parseAccountSalaryRequest({ enabled: false, salary: null })).toEqual({ enabled: false, salary: null })
    expect(parseAccountSalaryRequest({ enabled: true, salary: null })).toBeNull()
    expect(parseAccountSalaryRequest({ enabled: "sí", salary: ok })).toBeNull()
    expect(parseAccountSalaryRequest({ enabled: false, salary: { ...ok, min: 9, max: 5 } })).toBeNull() // mínimo mayor que máximo
    expect(parseAccountSalaryRequest({ enabled: false, salary: { amount: -3, currency: "COP", period: "monthly", basis: "net" } })).toBeNull()
  })
  it("a la extensión solo viaja si está activada y es válida", () => {
    expect(salaryForExtension({ enabled: true, salary: ok as never })).toEqual(ok)
    expect(salaryForExtension({ enabled: false, salary: ok as never })).toBeNull()
    expect(salaryForExtension({ enabled: true, salary: null })).toBeNull()
  })
  it("lo que se guarda lleva la bandera junto a la expectativa", () => {
    expect(toStoredSalary({ enabled: true, salary: ok as never })).toEqual({ enabled: true, ...ok })
    expect(toStoredSalary({ enabled: false, salary: null })).toBeNull()
  })
})

describe("expectativa salarial guardada en la cuenta", () => {
  const ana = "11111111-1111-4111-8111-111111111111"
  const luis = "22222222-2222-4222-8222-222222222222"
  let db: Db
  beforeEach(async () => {
    db = await createTestDb()
    const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    for (const f of ["0016_accounts.sql", "0021_profile_city.sql", "0034_profile_resume.sql", "0035_profile_resume_size.sql", "0036_profile_extension_prefs.sql", "0037_profile_salary_expectation.sql", "0039_profile_stories.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    for (const [id, n] of [[ana, "Ana"], [luis, "Luis"]]) await client.exec(`insert into public.profiles (id, name, country, role_interests) values ('${id}', '${n}', 'CO', '{Diseñador}')`)
  })
  it("guarda y lee la de cada persona; no se mezclan", async () => {
    expect(await getAccountSalary(db, ana)).toEqual({ enabled: false, salary: null })
    expect(await saveAccountSalary(db, ana, { enabled: true, salary: { ...ok, min: 7000000, max: 9000000 } as never })).toBe(true)
    expect(await getAccountSalary(db, ana)).toEqual({ enabled: true, salary: { ...ok, min: 7000000, max: 9000000 } })
    expect(await getAccountSalary(db, luis)).toEqual({ enabled: false, salary: null })
  })
  it("desactivarla conserva las cifras; borrarla las quita", async () => {
    await saveAccountSalary(db, ana, { enabled: false, salary: ok as never })
    expect(await getAccountSalary(db, ana)).toEqual({ enabled: false, salary: ok })
    await saveAccountSalary(db, ana, { enabled: false, salary: null })
    expect(await getAccountSalary(db, ana)).toEqual({ enabled: false, salary: null })
  })
})

describe("la expectativa que entrega la ruta llega a la extensión (error de la Fase 4b: «Conectar» nunca la llevaba)", () => {
  const salary = { amount: 6000000, currency: "COP", period: "monthly", basis: "net" }
  it("entiende la forma de la ruta (`{ enabled, salary }`) y la guardada (`{ enabled, ...cifras }`)", async () => {
    const { parseAccountSalary, salaryForExtension } = await import("@/lib/extension/salary")
    expect(salaryForExtension(parseAccountSalary({ enabled: true, salary }))).toEqual(salary)
    expect(salaryForExtension(parseAccountSalary({ enabled: true, ...salary }))).toEqual(salary)
  })
  it("apagada o sin cifra válida, no viaja", async () => {
    const { parseAccountSalary, salaryForExtension } = await import("@/lib/extension/salary")
    expect(salaryForExtension(parseAccountSalary({ enabled: false, salary }))).toBeNull()
    expect(salaryForExtension(parseAccountSalary({ enabled: true, salary: { currency: "COP" } }))).toBeNull()
    expect(salaryForExtension(parseAccountSalary(null))).toBeNull()
  })
})
