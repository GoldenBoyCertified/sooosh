import { describe, expect, it } from "vitest"
import { fetchBambooHR, mapBambooOffer } from "@/lib/sources/adapters/bamboohr"
import { parseAtsUrl } from "@/lib/sources/companies"
import { externalToDraft } from "@/lib/sources/normalize"

const res = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status })
const LIST = { result: [
  { id: "1036", jobOpeningName: "Ejecutivo PYME | Fintech", departmentLabel: "Ventas", employmentStatusLabel: "Full-Time", location: { city: "Ciudad de México", state: null }, atsLocation: { country: "Mexico", city: null, state: null }, isRemote: null },
  { id: "1037", jobOpeningName: "Demo Job for Hiring Call", atsLocation: { country: "Mexico" } },
  { id: "1038", jobOpeningName: "Senior React Engineer", departmentLabel: "Tecnología", employmentStatusLabel: "Full-Time", atsLocation: { country: "Colombia", city: "Bogotá" }, isRemote: true },
] }
const DETAIL = (id: string) => ({ result: { jobOpening: { description: "<p>Buscamos persona con experiencia.</p><h3>Requisitos</h3><ul><li>Inglés intermedio</li><li>2 años de experiencia</li></ul>", datePosted: "2026-11-20", jobOpeningShareUrl: `https://konfio.bamboohr.com/careers/${id}` } } })

describe("adaptador de BambooHR", () => {
  it("lee la lista y el detalle de cada vacante, y descarta las que no son vacantes", async () => {
    const asked: string[] = []
    const f = (async (u: string) => {
      asked.push(u)
      if (u.endsWith("/careers/list")) return res(LIST)
      return res(DETAIL(u.split("/").at(-2)!))
    }) as unknown as typeof fetch
    const r = await fetchBambooHR("konfio", "Konfío", { fetchImpl: f, pauseMs: 0 })
    expect(r.complete).toBe(true)
    expect(r.jobs.map((j) => j.title)).toEqual(["Ejecutivo PYME | Fintech", "Senior React Engineer"])
    expect(asked).toContain("https://konfio.bamboohr.com/careers/1036/detail")
    const mx = r.jobs[0]
    expect(mx).toMatchObject({ sourceKey: "bamboohr:konfio", company: "Konfío", url: "https://konfio.bamboohr.com/careers/1036", postedAt: "2026-11-20", employmentType: "Tiempo completo", countries: ["Mexico"] })
    expect(externalToDraft(mx)!.draft).toMatchObject({ country: "MX" })
    expect(externalToDraft(r.jobs[1])!.draft).toMatchObject({ country: "CO", workMode: "remoto" })
  })
  it("un tablero que no existe da un error claro; un detalle caído no tumba la lectura", async () => {
    await expect(fetchBambooHR("noexiste", undefined, { fetchImpl: (async () => res({}, 404)) as unknown as typeof fetch, pauseMs: 0 })).rejects.toThrow(/No existe/)
    const f = (async (u: string) => (u.endsWith("/list") ? res(LIST) : res({}, 500))) as unknown as typeof fetch
    const r = await fetchBambooHR("konfio", undefined, { fetchImpl: f, pauseMs: 0 })
    expect(r.jobs).toHaveLength(2) // se guardan con lo de la lista
  })
  it("con más vacantes que el tope no se declara «completa» (no se cierra lo que no se vio)", async () => {
    const big = { result: Array.from({ length: 5 }, (_, i) => ({ id: String(i), jobOpeningName: `Cargo ${i}`, atsLocation: { country: "Mexico" } })) }
    const f = (async (u: string) => (u.endsWith("/list") ? res(big) : res(DETAIL("x")))) as unknown as typeof fetch
    const r = await fetchBambooHR("x", undefined, { fetchImpl: f, pauseMs: 0, maxDetails: 3 })
    expect(r.jobs).toHaveLength(3)
    expect(r.complete).toBe(false)
  })
  it("mapea marcadores de lugar sin inventar", () => {
    expect(mapBambooOffer({ id: 1, jobOpeningName: "Prueba" }, null, "x")).toBeNull()
    expect(mapBambooOffer({ id: 1, jobOpeningName: "Analista" }, null, "x")).toMatchObject({ locationText: undefined, countries: undefined })
  })
  it("reconoce los enlaces de un tablero de BambooHR", () => {
    expect(parseAtsUrl("https://konfio.bamboohr.com/careers/1036")).toEqual({ ats: "bamboohr", token: "konfio" })
    expect(parseAtsUrl("https://www.bamboohr.com/")).toBeNull()
  })
})
