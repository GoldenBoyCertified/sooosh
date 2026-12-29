import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

describe("oferta sin CV en la cuenta (1-dic-2026)", () => {
  for (const f of ["components/jobs/job-detail.tsx", "components/offers/offer-import.tsx"]) {
    it(`${f}: sin CV no hay «Adaptar mi CV» ni selector de CV; hay una caja para subirlo`, () => {
      const s = readFileSync(f, "utf8")
      expect(s).toMatch(/(\{profile && \(|adaptButton =\s*profile && \()\s*<Button variant="outline" className="flex-1" disabled=\{adaptation\.busy\}/)
      expect(s).toContain("{!profile && <UploadCvPrompt />}")
      expect(s).not.toContain("TailoredAts")
    })
  }
})

describe("la caja de subir el CV sube y lee el archivo en la misma página", () => {
  const s = readFileSync("components/offers/upload-cv-prompt.tsx", "utf8")
  it("el botón abre el selector del sistema y el CV pasa a ser el perfil sin salir de la oferta", () => {
    expect(s).toContain("input.current?.click()")
    expect(s).toContain('type="file"')
    expect(s).toContain("parseCvFileSafe(")
    expect(s).toContain("setSearchProfile(")
    expect(s).not.toContain("router.push")
  })
})

describe("adaptar el CV sin salir de la página (1-dic-2026)", () => {
  const a = readFileSync("components/offers/offer-adapt.tsx", "utf8")
  it("el motor usa etapas reales, la persona elige con qué CV (opción propia para el optimizado) y el resumen con IA pide confirmación", () => {
    expect(a).toContain("onStage:")
    expect(a).toContain("<RadioGroupItem")
    expect(a).toContain('value="ats"')
    expect(a).toContain("isLocalCurrent(profile.atsVersion")
    expect(a).toContain("needsChoice")
    expect(a).toContain("Detalle del análisis")
    expect(a).not.toContain("router.push")
  })
  it("las dos pantallas muestran el selector de CV, el avance y el panel lateral; la de adaptar ya no navega", () => {
    for (const f of ["components/jobs/job-detail.tsx", "components/offers/offer-import.tsx"]) {
      const s = readFileSync(f, "utf8")
      expect(s).toContain("<CvChoice adapt={adaptation} />")
      expect(s).toContain("<AdaptPanel adapt={adaptation} />")
      expect(s).toContain("<AdaptDrawer adapt={adaptation}")
      expect(s).not.toContain("savePrefill")
    }
  })
})
