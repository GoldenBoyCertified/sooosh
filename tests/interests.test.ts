import { describe, expect, it } from "vitest"
import { familiesOfInterests } from "@/lib/jobs/interests"
import { offerCardFor } from "@/lib/jobs/offer-card"
import type { Offer } from "@/lib/schemas/offer"

describe("cargos de interés → familias (feed por perfil)", () => {
  it("convierte los cargos escritos por la persona en familias, sin repetir", () => {
    expect(familiesOfInterests(["Diseñador UX/UI", "Product Designer", "Diseñador de producto"])).toEqual(["diseno-digital"])
    expect(familiesOfInterests(["Desarrollador backend", "Diseñador UX/UI"]).sort()).toEqual(["desarrollo", "diseno-digital"])
  })
  it("ignora lo que no es del sector o no se reconoce", () => {
    expect(familiesOfInterests(["Cocinero", "xyz"])).toEqual([])
    expect(familiesOfInterests([])).toEqual([])
  })
})

describe("tarjeta de una oferta guardada con datos incompletos", () => {
  it("no revienta: devuelve lo mínimo", () => {
    expect(() => offerCardFor({ title: "X" } as unknown as Offer, "", undefined)).not.toThrow()
  })
})
