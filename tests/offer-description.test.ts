import { describe, expect, it } from "vitest"
import { extractDescription } from "@/lib/offer/description"

describe("descripción de la oferta", () => {
  it("toma lo que sigue al título «Descripción…» hasta la primera sección y deja fuera los datos sueltos", () => {
    const t = ["Especialista UX/UI Senior", "Detalles del empleo", "$1.500.000 - $7.800.000 por mes", "Tiempo completo", "Descripción completa del empleo", "Descripción del cargo", "Buscamos un Especialista UX/UI Senior con experiencia en investigación y diseño.", "El profesional será responsable de diseñar experiencias digitales intuitivas.", "Habilidades / Conocimientos obligatorios", "Dominio avanzado de Figma para diseño de interfaces."].join("\n")
    expect(extractDescription(t)).toEqual(["Buscamos un Especialista UX/UI Senior con experiencia en investigación y diseño.", "El profesional será responsable de diseñar experiencias digitales intuitivas."])
  })
  it("sin ese título, toma los párrafos entre el título y la primera sección", () => {
    const t = ["Diseñador UX", "Somos una empresa de tecnología que busca a alguien para liderar la experiencia de producto.", "Requisitos", "Figma y prototipado avanzado"].join("\n")
    expect(extractDescription(t)).toEqual(["Somos una empresa de tecnología que busca a alguien para liderar la experiencia de producto."])
  })
  it("siempre devuelve algo si hay texto, aunque no haya ni títulos ni párrafos largos", () => {
    expect(extractDescription("Analista\nTrabajo en equipo\nExcel").length).toBeGreaterThan(0)
    expect(extractDescription("")).toEqual([])
  })
})
