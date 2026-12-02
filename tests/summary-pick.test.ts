import { describe, expect, it } from "vitest"
import { pickBestSummary } from "@/lib/ats/summary-pick"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

const cv = cvSchema.parse({
  header: { fullName: "Ana", headline: "Diseñadora de producto" },
  summary: "Diseñadora de producto con experiencia en Figma, prototipado y sistemas de diseño en banca digital.",
  skills: [{ items: ["Figma", "Prototipado", "Design Systems", "Investigación de usuarios"] }],
  experience: [{ company: "Acme", role: "Diseñadora de producto", startDate: "2018", endDate: "2024", bullets: ["Construí un sistema de diseño en Figma para la banca digital.", "Lideré pruebas de usabilidad con usuarios."] }],
})
const offer = offerSchema.parse({ title: "Product Designer", language: "es", responsibilities: ["Construir sistemas de diseño"], requirements: ["Figma", "Prototipado", "Pruebas de usabilidad", "Design Systems"], niceToHave: [], tools: ["Figma"] })

/** Modelo simulado: devuelve los textos en orden, uno por llamada. */
const seq = (...texts: string[]) => {
  let i = 0
  return { name: "fake", generateStructured: async () => ({ data: { summary: texts[Math.min(i++, texts.length - 1)] } }) } as never
}

describe("resumen con prueba: solo se ofrece si mejora el encaje", () => {
  it("prueba varias versiones (la de términos sin IA y las de la IA), mide cada una y elige la que más sube el encaje", async () => {
    const good = "Diseñadora de producto con Figma, prototipado, Design Systems y pruebas de usabilidad. Investigación de usuarios en banca digital."
    const weak = "Diseñadora de producto con experiencia en banca digital. Trabaja con equipos de producto."
    const r = await pickBestSummary(cv, offer, "es", { provider: seq(weak, good) })
    expect(r.tried.map((t) => t.mode)).toEqual(expect.arrayContaining(["rewrite", "facts"]))
    expect(r.tried.every((t) => t.score !== null)).toBe(true)
    const best = Math.max(...r.tried.map((t) => t.score!))
    if (r.summary) {
      expect(r.score!).toBe(Math.round(best))
      expect(r.score!).toBeGreaterThan(r.baseline)
    }
  })
  it("si ninguna versión mejora el encaje, no se ofrece ninguna (se queda el resumen de la persona)", async () => {
    const chef = offerSchema.parse({ title: "Chef", language: "es", responsibilities: [], requirements: ["Cocina de autor"], niceToHave: [], tools: [] })
    const empty = "Diseñadora de producto con trayectoria en banca digital. Disfruta el trabajo en equipo y la comunicación."
    const r = await pickBestSummary(cv, chef, "es", { provider: seq(empty, empty) })
    expect(r.summary).toBeNull()
    expect(r.reason).toBe("no-mejora")
    expect(r.score).not.toBeNull()
  })
  it("una versión de la IA que inventa (herramientas o cifras que el CV no tiene) no pasa el verificador y no cuenta", async () => {
    const invented = "Diseñadora de producto con Figma y Sketch, 12 años de experiencia, reduciendo 40 % el abandono. Lideró un equipo de 8 personas."
    const r = await pickBestSummary(cv, offer, "es", { provider: seq(invented, invented, invented, invented) })
    expect(r.tried.filter((t) => t.mode !== "terms").every((t) => t.text === null)).toBe(true)
    if (r.summary) expect(r.summary).not.toMatch(/Sketch|12 años|40 %|8 personas/)
  })
  it("sin resumen en el CV no se prueba «reescribir»; sin IA se dice por qué y, si la versión de términos mejora, aun así se ofrece", async () => {
    const noSummary = cvSchema.parse({ ...cv, summary: undefined })
    const down = { name: "x", generateStructured: async () => { throw new Error("sin IA") } } as never
    const r = await pickBestSummary(noSummary, offer, "es", { provider: down })
    expect(r.tried.map((t) => t.mode)).not.toContain("rewrite")
    expect(r.tried.find((t) => t.mode === "facts")?.reason).toBe("ia-no-disponible")
  })
})
