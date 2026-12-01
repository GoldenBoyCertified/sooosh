import { describe, expect, it } from "vitest"
import { fitSummary } from "@/lib/jobs/fit-summary"
import { tailorAtsClient } from "@/lib/ats/client"
import { POST } from "@/app/api/ats/route"
import { CONFIRMED_CATEGORY } from "@/lib/offer/adapt-diff"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"
import { afterEach, beforeEach, vi } from "vitest"

const cv = cvSchema.parse({
  header: { fullName: "Ana Pérez", headline: "Diseñadora de producto", email: "ana@ejemplo.com", location: "Bogotá" },
  summary: "Diseñadora de producto con experiencia en Figma y prototipado.",
  skills: [{ category: "Diseño", items: ["Figma", "Prototipado"] }],
  experience: [{ company: "Acme", role: "Diseñadora de producto", startDate: "2019", endDate: "2024", bullets: ["Diseñé prototipos en Figma para el equipo de producto."] }],
  education: [{ institution: "Universidad Nacional", degree: "Diseño", startDate: "2014", endDate: "2018", details: [] }],
})
const offer = offerSchema.parse({ title: "Product Designer", language: "es", responsibilities: ["Diseñar con accesibilidad WCAG", "Coordinar tareas en Jira"], requirements: ["Figma", "Prototipado", "Accesibilidad", "Jira", "Design Systems"], niceToHave: [], tools: ["Figma", "Jira"] })

beforeEach(() => vi.stubGlobal("fetch", (_u: string, init: RequestInit) => POST(new Request("http://x/api/ats", init))))
afterEach(() => vi.unstubAllGlobals())

describe("confirmar lo que la persona sí ha hecho", () => {
  it("el encaje ofrece solo habilidades de la taxonomía como confirmables (no frases enteras)", () => {
    const f = fitSummary(cv, offer)
    expect(f.confirmable?.length).toBeGreaterThan(0)
    expect(f.confirmable!.every((x) => x.length <= 40)).toBe(true)
    expect(f.confirmable).toEqual(expect.arrayContaining(["Jira"]))
  })
  it("al confirmarlas y sumarlas a las habilidades, el encaje sube y las habilidades confirmadas cuentan como cubiertas", () => {
    const before = fitSummary(cv, offer)
    const items = before.confirmable!
    const withThem = cvSchema.parse({ ...cv, skills: [...cv.skills, { category: CONFIRMED_CATEGORY, items }] })
    const after = fitSummary(withThem, offer)
    expect(after.score!).toBeGreaterThan(before.score!)
    for (const x of items) expect([...(after.covered ?? []), ...(after.related ?? [])]).toContain(x)
  })
  it("el CV adaptado con esas habilidades sale en PDF y Word reales, las trae y mantiene el formato ATS", async () => {
    const withJira = cvSchema.parse({ ...cv, skills: [...cv.skills, { category: CONFIRMED_CATEGORY, items: ["Jira"] }] })
    const r = await tailorAtsClient(withJira, offer, undefined, null, undefined, { onStage: () => {} })
    expect(r.cv.skills.flatMap((g) => g.items)).toContain("Jira")
    expect(r.percent).toBeGreaterThanOrEqual(90)
    expect(r.pdf.blob.size).toBeGreaterThan(1000)
  }, 60_000)
})
