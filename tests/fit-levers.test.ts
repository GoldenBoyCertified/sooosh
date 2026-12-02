import { describe, expect, it } from "vitest"
import { computeFit } from "@/lib/analysis/fit"
import { termsSummary } from "@/lib/ats/summary-terms"
import { applyBulletEdits } from "@/lib/offer/figure-candidates"
import { verbFixes } from "@/lib/offer/verb-fixes"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

const cv = cvSchema.parse({
  header: { fullName: "Ana Pérez", headline: "Diseñadora de producto" },
  summary: "Diseñadora de producto con experiencia en banca digital. Trabajo con equipos de desarrollo. Me gusta aprender cosas nuevas cada día.",
  skills: [{ items: ["Figma", "Prototipado", "Design Systems", "Investigación de usuarios"] }],
  experience: [
    { company: "Acme", role: "Diseñadora de producto", startDate: "2019", endDate: "2024", bullets: ["Diseñé el flujo de registro de la aplicación móvil.", "Discovery y definición del problema con producto.", "Responsable de la documentación del sistema de diseño.", "Wireframes y prototipos de alta fidelidad en Figma."] },
  ],
})
const offer = offerSchema.parse({ title: "Product Designer", language: "es", responsibilities: ["Construir sistemas de diseño"], requirements: ["Figma", "Prototipado", "Design Systems", "Investigación de usuarios"], niceToHave: [], tools: ["Figma"] })

describe("resumen con lo que la oferta pide y el CV ya tiene", () => {
  it("parte de las 2 primeras frases del resumen, suma «Experiencia en …» y sube el encaje", () => {
    const t = termsSummary(cv, offer)!
    expect(t.startsWith("Diseñadora de producto con experiencia en banca digital. Trabajo con equipos de desarrollo.")).toBe(true)
    expect(t).toContain("Experiencia en")
    expect(t).not.toContain("Me gusta aprender")
    expect(t.length).toBeLessThanOrEqual(400)
    expect(computeFit({ ...cv, summary: t }, offer).overall).toBeGreaterThan(computeFit(cv, offer).overall)
  })
  it("solo nombra términos que el CV ya trae (nada inventado) y sin resumen parte del titular", () => {
    const noSummary = cvSchema.parse({ ...cv, summary: undefined })
    const t = termsSummary(noSummary, offer)!
    expect(t.startsWith("Diseñadora de producto.")).toBe(true)
    const known = ["Figma", "Prototipado", "Design Systems", "Investigación de usuarios"]
    const listed = t.split("Experiencia en ")[1].replace(/\.$/, "").split(", ")
    expect(listed.every((x) => known.includes(x))).toBe(true)
  })
  it("sin nada que sumar devuelve null", () => {
    const other = offerSchema.parse({ title: "Chef", language: "es", responsibilities: [], requirements: ["Cocina de autor"], niceToHave: [], tools: [] })
    expect(termsSummary(cv, other)).toBeNull()
  })
})

describe("logros sin verbo de acción", () => {
  it("antepone «Realicé» solo a los que empiezan como sustantivo; no toca los que ya tienen verbo ni las tareas", () => {
    const f = verbFixes(cv)
    expect(f.map((x) => x.from)).toEqual(["Discovery y definición del problema con producto.", "Wireframes y prototipos de alta fidelidad en Figma."])
    expect(f[0].to).toBe("Realicé discovery y definición del problema con producto.")
    const edited = applyBulletEdits(cv, f.map((x) => ({ from: x.from, to: x.to })))
    expect(edited.experience[0].bullets[0]).toBe("Diseñé el flujo de registro de la aplicación móvil.")
    expect(edited.experience[0].bullets[2]).toBe("Responsable de la documentación del sistema de diseño.")
  })
  it("en un CV en inglés usa «Performed» y respeta el límite y lo ya cambiado", () => {
    const en = cvSchema.parse({ header: { fullName: "Ana" }, summary: "Product designer with experience in digital banking and the design of mobile products for teams.", experience: [{ company: "Acme", role: "Designer", startDate: "2020", bullets: ["User research and usability testing with the product team.", "Wireframes and prototypes for the mobile app."] }] })
    const f = verbFixes(en, { limit: 1 })
    expect(f).toHaveLength(1)
    expect(f[0].to.startsWith("Performed user research")).toBe(true)
    expect(verbFixes(en, { skip: new Set([f[0].from]) }).map((x) => x.from)).not.toContain(f[0].from)
  })
})
