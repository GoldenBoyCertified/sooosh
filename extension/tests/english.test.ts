import { describe, expect, test } from "vitest"
import { pickEnglishOption, scoreOption, type EnglishLevel } from "../core/english"

const BASIC4 = ["Basic", "Intermediate", "Advanced", "Fluent"]
describe("a qué opción de un formulario corresponde cada nivel", () => {
  test.each<[EnglishLevel, string[], string | undefined]>([
    ["A1", BASIC4, "Basic"], ["A2", BASIC4, "Basic"], ["B1", BASIC4, "Intermediate"], ["B2", BASIC4, "Intermediate"], ["C1", BASIC4, "Advanced"], ["C2", BASIC4, "Fluent"],
    ["C2", ["Native", "Fluent", "Advanced", "Intermediate", "Basic"], "Native"],
    ["B2", ["Beginner", "Intermediate", "Upper-intermediate", "Advanced"], "Upper-intermediate"],
    ["C1", ["A1", "A2", "B1", "B2", "C1", "C2"], "C1"], ["B1", ["A1 - A2", "B1 - B2", "C1 - C2"], "B1 - B2"],
    ["B2", ["Básico", "Intermedio", "Avanzado", "Nativo"], "Intermedio"], ["C1", ["Básico", "Intermedio", "Avanzado", "Nativo"], "Avanzado"],
    ["C1", ["Básico", "Intermediário", "Avançado", "Fluente"], "Avançado"],
  ])("%s en %j → %s", (level, options, out) => expect(pickEnglishOption(level, options)).toBe(out))

  test("nunca inventa: sin escala, sin opción cercana o con empate, no elige", () => {
    expect(pickEnglishOption("B2", ["Select...", "Yes", "No"])).toBeUndefined()
    expect(pickEnglishOption("B2", ["Fluent"])).toBeUndefined() // una sola opción reconocible: no hay escala
    expect(pickEnglishOption("A1", ["Intermediate", "Advanced", "Fluent"])).toBeUndefined() // la más cercana está a más de un nivel
    expect(pickEnglishOption("B2", ["Intermediate (B1)", "Upper (B2/C1)", "Advanced (C1)", "Other"])).toBeDefined()
    expect(pickEnglishOption("C1", ["Advanced", "Fluent", "Basic"])).toBe("Advanced")
    expect(pickEnglishOption("B2", ["Elementary", "Intermediate low", "Intermediate high", "Advanced"])).toBeUndefined() // dos «intermedias» iguales: empate
  })
  test("lo que no es un nivel no cuenta", () => {
    for (const t of ["Select...", "Other", "Yes", "", "No answer"]) expect(scoreOption(t)).toBeUndefined()
  })
})
