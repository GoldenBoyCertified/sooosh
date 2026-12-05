import { describe, expect, it } from "vitest"
import { fetchWorkday, mapWorkdayJob, parseWdToken, wdLocationServed, wdServedCountryIds } from "@/lib/sources/adapters/workday"
import { parseAtsUrl } from "@/lib/sources/companies"
import { externalToDraft } from "@/lib/sources/normalize"

const res = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })

describe("adaptador de Workday", () => {
  it("el token empresa.wdN.Sitio se parte bien, y uno mal escrito se rechaza", () => {
    expect(parseWdToken("rappi.wd12.Rappi_jobs")).toEqual({ tenant: "rappi", wd: "wd12", site: "Rappi_jobs" })
    expect(parseWdToken("bbva.wd3.BBVA")).toEqual({ tenant: "bbva", wd: "wd3", site: "BBVA" })
    expect(parseWdToken("sinformato")).toBeNull()
    expect(parseWdToken("a.b.c")).toBeNull()
  })

  it("filtra por el lugar de la lista ANTES de pedir el detalle: países atendidos sí, el resto no", () => {
    expect(wdLocationServed("COL-Bogotá")).toBe(true)
    expect(wdLocationServed("MEX-Ciudad de México")).toBe(true)
    expect(wdLocationServed("ESP-Madrid")).toBe(true)
    expect(wdLocationServed("DEU-Berlin")).toBe(false)
    expect(wdLocationServed("USA-Austin")).toBe(false)
    expect(wdLocationServed("Madrid, Spain")).toBe(true)
    expect(wdLocationServed("36 Locations")).toBe(true) // varios lugares: se decide con el detalle
    expect(wdLocationServed("Singapore")).toBe(false)
    expect(wdLocationServed(undefined)).toBe(true)
  })

  it("lee la lista paginada (20 por página), pide solo el detalle de lo atendible y arma ofertas con enlace al original", async () => {
    const calls: string[] = []
    const page = (n: number) => Array.from({ length: n }, (_, i) => ({ title: `Cargo ${i}`, externalPath: `/job/${i % 2 ? "COL-Bogot" : "DEU-Berlin"}/Cargo_JR${i}`, locationsText: i % 2 ? "COL-Bogotá" : "DEU-Berlin", bulletFields: [`JR${i}`] }))
    const f = (async (u: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${u}`)
      if (init?.method === "POST") {
        const { offset } = JSON.parse(String(init.body)) as { offset: number }
        return res({ total: 25, jobPostings: offset === 0 ? page(20) : page(5).map((x, i) => ({ ...x, externalPath: x.externalPath.replace(/JR\d+/, `JR${20 + i}`) })) })
      }
      const id = u.split("_").pop()!
      return res({ jobPostingInfo: { title: `Analista ${id}`, jobDescription: "<p>Texto</p><ul><li>SQL</li><li>Python</li></ul>", location: "COL-Bogotá", startDate: "2026-11-25", timeType: "Full time", jobReqId: id, externalUrl: `https://acme.wd3.myworkdayjobs.com/Sitio/job/COL-Bogot/Analista_${id}`, country: { descriptor: "Colombia" } } })
    }) as unknown as typeof fetch
    const r = await fetchWorkday("acme.wd3.Sitio", "Acme", { fetchImpl: f, pauseMs: 0 })
    expect(calls.filter((c) => c.startsWith("POST"))).toHaveLength(2) // dos páginas de la lista
    const details = calls.filter((c) => c.startsWith("GET"))
    expect(details.every((c) => c.includes("COL-Bogot"))).toBe(true) // nunca pidió el detalle de Berlín
    expect(r.jobs.length).toBe(details.length)
    expect(r.complete).toBe(false) // lectura parcial y con tope: no cierra lo que no vio
    expect(r.jobs[0]).toMatchObject({ sourceKey: "workday:acme.wd3.Sitio", sourceName: "workday", company: "Acme", employmentType: "Tiempo completo", postedAt: "2026-11-25", countries: ["Colombia"] })
    expect(r.jobs[0].url).toMatch(/^https:\/\/acme\.wd3\.myworkdayjobs\.com\//)
    expect(externalToDraft(r.jobs[0])!.draft).toMatchObject({ country: "CO", apply: { method: "formulario" } })
  })

  it("respeta el tope de detalles y un tablero que no existe da un error claro", async () => {
    const f = (async (_u: string, init?: RequestInit) => (init?.method === "POST" ? res({ total: 3, jobPostings: [1, 2, 3].map((i) => ({ title: `C${i}`, externalPath: `/job/x/C_${i}`, locationsText: "COL-Bogotá" })) }) : res({ jobPostingInfo: { title: "T", externalUrl: "https://a.wd3.myworkdayjobs.com/S/job/x/T_1", jobDescription: "x" } }))) as unknown as typeof fetch
    expect((await fetchWorkday("a.wd3.S", undefined, { fetchImpl: f, pauseMs: 0, maxDetails: 2 })).jobs).toHaveLength(2)
    await expect(fetchWorkday("a.wd3.S", undefined, { fetchImpl: (async () => res({}, 422)) as unknown as typeof fetch, pauseMs: 0 })).rejects.toThrow(/No existe/)
    await expect(fetchWorkday("malescrito", undefined, { pauseMs: 0 })).rejects.toThrow(/mal escrito/)
  })

  it("una vacante sin enlace o sin título no se guarda; remoto se reconoce", () => {
    expect(mapWorkdayJob({ title: "X" }, {})).toBeNull()
    expect(mapWorkdayJob({ externalUrl: "https://a/b" }, {})).toBeNull()
    expect(mapWorkdayJob({ title: "Dev", externalUrl: "https://a/b", remoteType: "Remote" }, {})).toMatchObject({ workMode: "remoto", remote: true })
  })

  it("la dirección de un tablero de Workday no se confunde con otro sistema", () => {
    expect(parseAtsUrl("https://rappi.wd12.myworkdayjobs.com/es/Rappi_jobs")).toBeNull() // el directorio guarda el token completo; no se infiere de la dirección
  })

  it("en un tablero con filtro de país, pide solo Colombia, México y España en vez de recorrer el mundo", async () => {
    const facets = [{ facetParameter: "locationMainGroup", values: [{ facetParameter: "locationCountry", values: [{ descriptor: "Japan", id: "jp" }, { descriptor: "Colombia", id: "co1" }, { descriptor: "Mexico", id: "mx1" }, { descriptor: "Spain", id: "es1" }] }] }]
    expect(wdServedCountryIds(facets)).toEqual(["co1", "mx1", "es1"])
    expect(wdServedCountryIds([{ facetParameter: "timeType", values: [] }])).toBeUndefined() // sin filtro de país: se recorre todo
    expect(wdServedCountryIds([{ facetParameter: "locationCountry", values: [{ descriptor: "Japan", id: "jp" }] }])).toEqual([]) // con filtro pero sin lugares nuestros
    const bodies: { appliedFacets: Record<string, string[]>; offset: number }[] = []
    const f = (async (u: string, init?: RequestInit) => {
      if (init?.method === "POST") {
        const b = JSON.parse(String(init.body))
        bodies.push(b)
        return res({ total: 1, facets, jobPostings: [{ title: "Analista", externalPath: "/job/x/Analista_1", locationsText: "COL-Bogotá" }] })
      }
      return res({ jobPostingInfo: { title: "Analista", externalUrl: "https://a.wd3.myworkdayjobs.com/S/job/x/Analista_1", jobDescription: "<p>x</p>", location: "COL-Bogotá" } })
    }) as unknown as typeof fetch
    const r = await fetchWorkday("a.wd3.S", undefined, { fetchImpl: f, pauseMs: 0 })
    expect(bodies[0].appliedFacets).toEqual({}) // primera página: sin filtro, para conocer los filtros
    expect(bodies[1].appliedFacets).toEqual({ locationCountry: ["co1", "mx1", "es1"] })
    expect(bodies[1].offset).toBe(0)
    expect(r.jobs).toHaveLength(1)
    // un tablero con filtro y sin lugares nuestros no pide ni una oferta
    const none = (async () => res({ total: 9, facets: [{ facetParameter: "locationCountry", values: [{ descriptor: "Japan", id: "jp" }] }], jobPostings: [{ title: "X", externalPath: "/job/x/X_1", locationsText: "2 Locations" }] })) as unknown as typeof fetch
    expect((await fetchWorkday("a.wd3.S", undefined, { fetchImpl: none, pauseMs: 0 })).jobs).toEqual([])
  })

  it("lee primero las ofertas nuevas y con lo que sobra refresca las ya guardadas, girando para recorrerlas todas", async () => {
    const paths = [1, 2, 3, 4, 5, 6].map((i) => `/job/COL-Bogota/Cargo_R${i}`)
    const asked: string[] = []
    const f = (async (u: string, init?: RequestInit) => {
      if (init?.method === "POST") return res({ total: 6, jobPostings: paths.map((p, i) => ({ title: `C${i}`, externalPath: p, locationsText: "COL-Bogotá" })) })
      asked.push(u.split("/").pop()!)
      return res({ jobPostingInfo: { title: "T", externalUrl: u.replace("/wday/cxs/a/S", "/S"), jobDescription: "<p>x</p>" } })
    }) as unknown as typeof fetch
    const known = new Set(paths.slice(0, 4).map((p) => `https://a.wd3.myworkdayjobs.com/S${p}`)) // R1..R4 ya guardadas; R5 y R6 nuevas
    await fetchWorkday("a.wd3.S", undefined, { fetchImpl: f, pauseMs: 0, maxDetails: 3, known, round: 0 })
    expect(asked).toEqual(["Cargo_R5", "Cargo_R6", "Cargo_R1"]) // nuevas primero, luego la primera de las guardadas
    asked.length = 0
    await fetchWorkday("a.wd3.S", undefined, { fetchImpl: f, pauseMs: 0, maxDetails: 3, known, round: 1 })
    expect(asked).toEqual(["Cargo_R5", "Cargo_R6", "Cargo_R4"]) // en la siguiente lectura la ventana gira (3 % 4 = R4)
  })
})

import { isRateLimited, withAttemptTimeout, withRetry } from "@/lib/sources/types"
import { companyAlert } from "@/lib/sources/companies"

describe("Workday: límite de lecturas (429) y tiempos de espera", () => {
  it("un 429 que no se levanta se anota como «limitó la lectura», no como un tiempo de espera agotado", async () => {
    const f = (async () => new Response("", { status: 429 })) as unknown as typeof fetch
    const err = await fetchWorkday("acme.wd3.Sitio", "Acme", { fetchImpl: f, pauseMs: 0 }).catch((e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect(isRateLimited((err as Error).message)).toBe(true)
    expect((err as Error).message).not.toContain("timeout")
  })
  it("cada reintento trae su propio tiempo de espera: tras esperar más que el plazo, el reintento NO nace vencido", async () => {
    let calls = 0
    const seenAborted: boolean[] = []
    const base = (async (_i: unknown, init?: RequestInit) => {
      seenAborted.push(!!init?.signal?.aborted)
      return new Response("", { status: ++calls === 1 ? 429 : 200 })
    }) as unknown as typeof fetch
    // Plazo de 20 ms por intento y espera de 80 ms entre intentos: con UNA sola señal creada al inicio el segundo intento llegaría vencido.
    const res = await withRetry(withAttemptTimeout(base, 20), [80])("https://x.test")
    expect(res.status).toBe(200)
    expect(seenAborted).toEqual([false, false])
  })
  it("una señal que ya trae quien llama se respeta", async () => {
    const own = new AbortController().signal
    let got: AbortSignal | null | undefined
    await withAttemptTimeout((async (_i: unknown, init?: RequestInit) => ((got = init?.signal), new Response("ok"))) as unknown as typeof fetch, 20)("https://x.test", { signal: own })
    expect(got).toBe(own)
  })
  it("las empresas «limitadas» no cuentan: 22 de 161 con error disparan la alerta, 0 con error no", () => {
    expect(companyAlert(22, 161)).toBe(true)
    expect(companyAlert(0, 161)).toBe(false)
  })
})

import { addCompany, failingCompanies, recordCompanySync } from "@/lib/sources/companies"
import { createTestDb } from "@/lib/db/testing"

describe("empresas con error vs. empresas que pidieron esperar", () => {
  it("las «Limitada» no cuentan para la alerta y se listan aparte; los «Error» sí", async () => {
    const db = await createTestDb()
    // Tabla mínima del directorio de empresas (el PGlite de pruebas no trae esa migración).
    await (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client.exec(
      "create table if not exists public.source_companies (id uuid primary key default gen_random_uuid(), ats text not null, token text not null, name text, active boolean not null default true, note text, last_synced_at timestamptz, last_status text, last_count integer, created_at timestamptz not null default now(), unique (ats, token))",
    )
    const ids: string[] = []
    for (let i = 0; i < 12; i++) ids.push((await addCompany(db, { ats: "workday", token: `t${i}.wd1.S${i}` })).id)
    for (const id of ids.slice(0, 10)) await recordCompanySync(db, id, "Limitada: Workday limitó la lectura (429)", 0)
    const r = await failingCompanies(db)
    expect(r.failing).toHaveLength(0)
    expect(r.limited).toHaveLength(10)
    expect(r.alert).toBe(false) // 10 limitadas de 12 NO son «error»
    for (const id of ids.slice(0, 6)) await recordCompanySync(db, id, "Error: algo se rompió", 0)
    const r2 = await failingCompanies(db)
    expect(r2.failing).toHaveLength(6)
    expect(r2.alert).toBe(true)
  })
})
