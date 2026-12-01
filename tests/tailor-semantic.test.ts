import { describe, expect, it } from "vitest"
import { tailorCv } from "@/lib/ats/tailor"
import { tailorCvHybrid } from "@/lib/ats/tailor-semantic"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

const cv = cvSchema.parse({
  header: { fullName: "Ana" },
  skills: [{ items: ["Excel", "Word", "Prototipos interactivos", "Figma"] }],
  experience: [{ company: "Acme", role: "Diseñadora", startDate: "2020", bullets: ["Organicé la agenda del equipo", "Validé flujos con personas usuarias", "Construí componentes reutilizables para el sistema"] }],
})
const offer = offerSchema.parse({ title: "Product Designer", language: "es", responsibilities: ["Pruebas de usabilidad"], requirements: ["Design System", "Figma"], niceToHave: [], tools: [] })

describe("orden por significado", () => {
  it("el puntaje por significado sube lo que la oferta pide aunque no comparta palabras (solo reordena)", () => {
    const semantic = new Map([["Validé flujos con personas usuarias", 1], ["Construí componentes reutilizables para el sistema", 0.9]])
    const t = tailorCv(cv, offer, { semantic, alpha: 0.7 })
    expect(t.cv.experience[0].bullets[0]).toBe("Validé flujos con personas usuarias")
    expect(new Set(t.cv.experience[0].bullets)).toEqual(new Set(cv.experience[0].bullets)) // mismos textos
    expect(t.cv.skills.flatMap((g) => g.items).sort()).toEqual(cv.skills.flatMap((g) => g.items).sort())
  })
  it("sin embeddings (Ollama sin configurar) se usa solo el orden por palabras, igual que antes", async () => {
    const r = await tailorCvHybrid(cv, offer)
    expect(r.semantic).toBe(false)
    expect(r.cv).toEqual(tailorCv(cv, offer).cv)
  })
})
