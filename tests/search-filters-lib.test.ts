import { describe, expect, it } from "vitest"
import { employmentValues, SKILL_FILTERS } from "@/lib/jobs/filters"

describe("filtros del buscador", () => {
  it("el tipo de contrato se traduce a los textos que hay en la base", () => {
    expect(employmentValues(["completo"])).toEqual(["Tiempo completo", "Indefinido"])
    expect(employmentValues(["contrato", "practicas"])).toEqual(["Contrato", "Temporal", "Prácticas"])
    expect(employmentValues(["otro"])).toEqual([])
  })
  it("las habilidades ofrecidas no se repiten", () => {
    expect(new Set(SKILL_FILTERS).size).toBe(SKILL_FILTERS.length)
  })
})
