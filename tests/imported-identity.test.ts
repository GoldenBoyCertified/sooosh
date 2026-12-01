import { describe, expect, it } from "vitest"
import { fixImportedIdentity } from "@/lib/offer/imported-identity"
import { offerSchema } from "@/lib/schemas/offer"

const base = { language: "es", responsibilities: [], requirements: [], niceToHave: [], tools: [] }
const text = "Especialista UX/UI Senior / Product Designer – Plataformas de Gestión Documental\nDetalles del empleo\nTiempo completo"

describe("cargo y empresa de la oferta del favorito", () => {
  it("la empresa de la página manda y el cargo vuelve a ser el título completo", () => {
    const o = offerSchema.parse({ ...base, title: "Especialista UX/UI Senior / Product Designer", company: "Plataformas de Gestión Documental" })
    const r = fixImportedIdentity(o, text, { company: "Socius Colombia SAS" })
    expect(r.company).toBe("Socius Colombia SAS")
    expect(r.title).toBe("Especialista UX/UI Senior / Product Designer – Plataformas de Gestión Documental")
  })
  it("sin empresa de la página, una «empresa» sacada del guion del título se descarta (no se inventa)", () => {
    const o = offerSchema.parse({ ...base, title: "Especialista UX/UI Senior / Product Designer", company: "Plataformas de Gestión Documental" })
    const r = fixImportedIdentity(o, text, {})
    expect(r.company).toBeUndefined()
    expect(r.title).toContain("Plataformas de Gestión Documental")
  })
  it("una empresa escrita como línea propia del texto se conserva", () => {
    const o = offerSchema.parse({ ...base, title: "Analista", company: "Hooli Perú" })
    expect(fixImportedIdentity(o, "Analista\nHooli Perú\nLima", {}).company).toBe("Hooli Perú")
  })
})
