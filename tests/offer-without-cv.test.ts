import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

describe("oferta sin CV en la cuenta (1-dic-2026)", () => {
  for (const f of ["components/jobs/job-detail.tsx", "components/offers/offer-import.tsx"]) {
    it(`${f}: sin CV no hay «Adaptar mi CV» ni versión ATS; hay una caja para subirlo`, () => {
      const s = readFileSync(f, "utf8")
      expect(s).toMatch(/\{profile && \(\s*<Button variant="outline" className="flex-1" onClick=\{adapt\}>\s*Adaptar mi CV/)
      expect(s).toContain("<UploadCvPrompt />")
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

describe("el CV de la persona en la columna izquierda", () => {
  it("es la misma tarjeta del inicio (CvFileCard), con su «x» y confirmación, y al quitarlo se borra también de la cuenta", () => {
    const c = readFileSync("components/offers/offer-cv-card.tsx", "utf8")
    expect(c).toContain("<CvFileCard")
    expect(c).toContain("clearSearchProfile()")
    expect(c).toContain("clearCv()")
    for (const f of ["components/jobs/job-detail.tsx", "components/offers/offer-import.tsx"]) expect(readFileSync(f, "utf8")).toContain("<OfferCvCard />")
  })
})
