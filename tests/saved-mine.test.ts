import { describe, expect, it } from "vitest"
import { mineFor, type SavedOffer } from "@/components/jobs/saved-offer"

const offer = (title: string, company: string | null, days: number): SavedOffer => ({ origin: "enlace", collectionId: null, note: null, id: title, title, company, url: "https://x.com", status: "vigente", offer: { title, language: "es", requirements: [], niceToHave: [], responsibilities: [] }, savedAt: new Date(Date.UTC(2026, 11, 20) - days * 86_400_000).toISOString(), text: "Manejo de Figma" })
const all = [offer("Senior Product Designers", "Hibrids", 0), offer("Diseñador/a UX/UI", "Calper", 30)]
const now = Date.UTC(2026, 11, 20)

describe("lo agregado por la persona en la cuadrícula", () => {
  it("buscando encuentra por empresa, cargo o texto, sin tildes y sin importar la antigüedad", () => {
    expect(mineFor(all, "hibrids", now).map((o) => o.company)).toEqual(["Hibrids"])
    expect(mineFor(all, "disenador", now).map((o) => o.company)).toEqual(["Calper"])
    expect(mineFor(all, "figma", now)).toHaveLength(2)
  })
  it("sin buscar, solo las de los últimos 14 días", () => {
    expect(mineFor(all, "", now).map((o) => o.company)).toEqual(["Hibrids"])
  })
})
