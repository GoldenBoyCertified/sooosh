import { describe, expect, it } from "vitest"
import { labelByHeadings, offerFromIndices, sectionOf } from "@/lib/ai/parse-offer-lines"

describe("títulos de sección sin modelo", () => {
  it("reconoce los títulos y no confunde un requisito que empieza igual", () => {
    expect(sectionOf("Habilidades / Conocimientos obligatorios")).toBe("req")
    expect(sectionOf("Conocimientos deseables")).toBe("nice")
    expect(sectionOf("Se valora")).toBe("nice")
    expect(sectionOf("Responsabilidades")).toBe("resp")
    expect(sectionOf("Qué harás:")).toBe("resp")
    expect(sectionOf("Detalles del empleo")).toBe("other")
    expect(sectionOf("Conocimientos de DocuWare")).toBeNull()
    expect(sectionOf("Conocimientos básicos de HTML, CSS y frameworks Frontend")).toBeNull()
    expect(sectionOf("Experiencia construyendo y manteniendo Design Systems.")).toBeNull()
  })
  const lines = ["Especialista UX/UI Senior", "Detalles del empleo", "Tiempo completo", "Descripción del cargo", "Buscamos a alguien con experiencia.", "Habilidades / Conocimientos obligatorios", "Se requiere un profesional con lo siguiente:", "Más de 5 años de experiencia en diseño UX/UI.", "Dominio avanzado de Figma.", "Conocimientos deseables", "Conocimientos de DocuWare", "Responsabilidades", "Diseñar arquitectura de información y flujos"]
  it("reparte las líneas y deja fuera lo que está antes o bajo títulos ajenos", () => {
    const ix = labelByHeadings(lines)!
    expect(ix.requirements).toEqual([6, 7, 8])
    expect(ix.niceToHave).toEqual([10])
    expect(ix.responsibilities).toEqual([12])
    const o = offerFromIndices(lines, ix)!
    expect(o.requirements).toEqual(["Más de 5 años de experiencia en diseño UX/UI.", "Dominio avanzado de Figma."]) // el «Se requiere…:» es encabezado y se descarta
    expect(o.title).toBe("Especialista UX/UI Senior")
  })
  it("sin títulos claros devuelve null (decide el modelo)", () => {
    expect(labelByHeadings(["Diseñador UX", "Buscamos a alguien", "con experiencia en Figma", "y trabajo en equipo"])).toBeNull()
  })
})
