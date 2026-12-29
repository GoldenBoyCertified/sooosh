import { describe, expect, it } from "vitest"
import { readPost } from "@/lib/offer/post"

describe("publicación de LinkedIn que anuncia una vacante", () => {
  it("saca el cargo y la empresa de sus propias frases", () => {
    expect(readPost("¡Buscamos Diseñador/a UX/UI para Acme!\nEn Acme estamos creciendo.")?.title).toBe("Diseñador/a UX/UI")
    expect(readPost("🚀 ¡Seguimos sumando talento!\nEn Hibrids estamos buscando Senior Product Designers que quieran ir más allá.")).toEqual({ title: "Senior Product Designers", company: "Hibrids" })
    expect(readPost("hola, estoy buscando un diseñador móvil / ux / ui part time\nel proyecto es una red social")?.title).toBe("Diseñador móvil / ux / ui part time")
  })
  it("el cargo en su propia línea gana al saludo (caso real «Red, excelente tarde»)", () => {
    const t = "Red, excelente tarde 🎅\nEstamos en búsqueda de la siguiente vacante:\n\n🎅 🌲 ✨ ☃ DISEÑADOR UX/UI ☃ ✨ 🌲 🎅\n\nObjetivo de puesto:\nGenerar y liderar la estrategia de innovación en experiencia de usuario.\n\nRequisitos\n-Experiencia de 5 años en experiencia de usuario"
    expect(readPost(t)?.title).toBe("Diseñador UX/UI")
  })
  it("«talento UX/UI DESIGNER» no es el cargo: lo genérico se quita (caso real 28-dic)", () => {
    expect(readPost("¡Hola, red! Estoy en búsqueda de talento UX/UI DESIGNER para laborar en Ciudad de México.\n¿Qué buscamos en ti?")?.title).toBe("UX/UI Designer")
  })
  it("si no hay cargo reconocible, el título nunca es un saludo", () => {
    expect(readPost("Buenas tardes red 👋\nEstamos buscando talento para el equipo comercial de la zona norte.")?.title).not.toMatch(/buenas/i)
  })
  it("sin frase de cargo usa la primera línea; sin búsqueda de personal no es una vacante", () => {
    expect(readPost("Vacante abierta en el equipo\nEscríbenos.")?.title).toBeTruthy()
    expect(readPost("Celebramos cinco años de la empresa.")).toBeNull()
  })
})
