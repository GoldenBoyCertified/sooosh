import { describe, expect, it } from "vitest"
import { AUTOSAVE_MS, validProfile } from "@/components/cv/use-resume-autosave"
import { emptyCv } from "@/lib/cv/merge"
import { SAMPLE_CV } from "@/lib/ats/sample-cv"

describe("guardado automático de Your resume", () => {
  it("solo guarda un perfil válido: con un cargo sin nombre espera a que se arregle", () => {
    expect(validProfile(SAMPLE_CV)).not.toBeNull()
    const incompleto = { ...SAMPLE_CV, experience: [{ ...SAMPLE_CV.experience[0], role: "" }] }
    expect(validProfile(incompleto)).toBeNull()
    expect(validProfile({ ...emptyCv() })).toBeNull() // sin nombre
  })
  it("espera un momento tras el último cambio (no guarda en cada tecla)", () => {
    expect(AUTOSAVE_MS).toBeGreaterThanOrEqual(1000)
  })
})

import { firstErrorPath } from "@/components/cv/reveal-field"

describe("ir al primer error", () => {
  it("encuentra la ruta del primer campo con error, en el orden del formulario", () => {
    const errors = { header: { fullName: { type: "too_small", message: "x" } }, experience: [{ role: { type: "too_small", message: "y" } }] }
    expect(firstErrorPath(errors)).toBe("header.fullName")
    expect(firstErrorPath({ experience: [undefined, { company: { type: "t", message: "m" } }] })).toBe("experience.1.company")
    expect(firstErrorPath({})).toBeNull()
  })
})
