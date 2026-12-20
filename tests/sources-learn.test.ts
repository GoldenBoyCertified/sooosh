import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { createTestDb } from "@/lib/db/testing"
import { listCompanies } from "@/lib/sources/companies"
import { companyFromLink, learnFromLinks } from "@/lib/sources/learn"
import { syncAllCompanies } from "@/lib/sources/sync"

describe("la app aprende empresas de los enlaces de postulación", () => {
  it("reconoce el tablero y descarta lo que no es una empresa", () => {
    expect(companyFromLink("https://jobs.ashbyhq.com/nubank/123")).toEqual({ ats: "ashby", token: "nubank" })
    expect(companyFromLink("https://job-boards.greenhouse.io/embed/job_app?for=acme")).toBeNull()
    expect(companyFromLink("https://www.magneto365.com/co/empleos/disenador-1")).toBeNull()
  })
  it("suma cada empresa una sola vez", async () => {
    const db = await createTestDb()
    const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client
    await client.exec("create table public.jobs (id uuid primary key default gen_random_uuid())") // 0006 le añade columnas
    for (const f of ["0006_sources.sql", "0010_more_ats.sql", "0028_ats_bamboohr.sql", "0029_ats_workday.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    const links = ["https://jobs.lever.co/acme-co/1", "https://jobs.lever.co/Acme-Co/2", "https://jobs.ashbyhq.com/otra/3"]
    const before = (await listCompanies(db)).length
    expect(await learnFromLinks(db, links)).toEqual(["lever:acme-co", "ashby:otra"])
    expect(await learnFromLinks(db, links)).toEqual([])
    expect((await listCompanies(db)).length).toBe(before + 2)
  })
})

describe("la lectura de empresas tiene un tiempo máximo y empieza por las más atrasadas", () => {
  it("sin tiempo no lee ninguna", async () => {
    const db = await createTestDb()
    const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client
    await client.exec("create table public.jobs (id uuid primary key default gen_random_uuid())")
    for (const f of ["0006_sources.sql", "0010_more_ats.sql", "0028_ats_bamboohr.sql", "0029_ats_workday.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    await learnFromLinks(db, ["https://jobs.lever.co/acme-co/1"])
    expect(await syncAllCompanies(db, 0, 0)).toEqual([])
  })
})
