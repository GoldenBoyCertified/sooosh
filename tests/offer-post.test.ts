import { describe, expect, it } from "vitest"
import { readPost } from "@/lib/offer/post"

describe("publicación de LinkedIn que anuncia una vacante", () => {
  it("saca el cargo y la empresa de sus propias frases", () => {
    expect(readPost("¡Buscamos Diseñador/a UX/UI para Acme!\nEn Acme estamos creciendo.")?.title).toBe("Diseñador/a UX/UI")
    expect(readPost("🚀 ¡Seguimos sumando talento!\nEn Hibrids estamos buscando Senior Product Designers que quieran ir más allá.")).toEqual({ title: "Senior Product Designers", company: "Hibrids" })
    expect(readPost("hola, estoy buscando un diseñador móvil / ux / ui part time\nel proyecto es una red social")?.title).toBe("Diseñador móvil / ux / ui part time")
  })
  it("sin frase de cargo usa la primera línea; sin búsqueda de personal no es una vacante", () => {
    expect(readPost("Vacante abierta en el equipo\nEscríbenos.")?.title).toBeTruthy()
    expect(readPost("Celebramos cinco años de la empresa.")).toBeNull()
  })
})
