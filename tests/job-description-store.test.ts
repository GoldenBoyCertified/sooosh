import { describe, expect, it } from "vitest"
import { descriptionOf, extractDescription, keepDescription } from "@/lib/offer/description"
import { externalToDraft } from "@/lib/sources/normalize"
import { toCard } from "@/lib/jobs/search"

describe("la descripción se guarda dentro de la oferta (sin columna nueva)", () => {
  it("una oferta de una fuente automática trae su descripción: la primera línea NO es el título", () => {
    const description = ["Buscamos a una persona de producto para liderar la experiencia de nuestra plataforma de pagos en Colombia.", "Trabajarás con diseño e ingeniería en un equipo pequeño.", "• Experiencia con Figma", "• 3 años diseñando producto"].join("\n")
    const r = externalToDraft({ sourceKey: "greenhouse:x", sourceName: "greenhouse", externalId: "1", title: "Product Designer", company: "Acme", url: "https://boards.greenhouse.io/acme/jobs/1", description, locationText: "Bogotá, Colombia", countries: ["Colombia"] } as never)
    expect(r?.draft.description?.[0]).toContain("Buscamos a una persona de producto")
  })
  it("sin título entre los párrafos, el primero cuenta (hasTitle: false)", () => {
    expect(extractDescription("Somos una empresa de logística que crece rápido en toda la región.\nRequisitos\nExcel avanzado", undefined, { hasTitle: false })).toEqual(["Somos una empresa de logística que crece rápido en toda la región."])
  })
  it("la tarjeta lee la descripción de offer.description y reescribir la oferta no la pierde", () => {
    const offer = { title: "X", description: ["Un párrafo."] }
    expect(descriptionOf(offer)).toEqual(["Un párrafo."])
    expect(keepDescription(offer, { title: "X" })).toEqual({ title: "X", description: ["Un párrafo."] })
    expect(keepDescription({ title: "X" }, { title: "Y" })).toEqual({ title: "Y" })
    expect(toCard({ offer } as never).description).toEqual(["Un párrafo."])
  })
})
