import { describe, expect, it } from "vitest"
import { atsFileName } from "@/lib/ats/filename"
import { LOCAL_FONTS, hasLocalFont, localFontCss } from "@/lib/ats/local-fonts"
import { DEFAULT_DESIGN, DESIGN_OPTIONS } from "@/lib/ats/design"
import { renderAtsDocx } from "@/lib/ats/docx"
import { extractFile } from "@/lib/ats/extract"
import { buildAtsDoc } from "@/lib/ats/model"
import { renderPdfFit } from "@/lib/ats/render"
import { SAMPLE_CV } from "@/lib/ats/sample-cv"
import { atsToText } from "@/lib/ats/text"
import { combineReports, verifyAtsFile } from "@/lib/ats/verify"

describe("fuentes de Pangram Pangram: la lista de Ajustes y la de archivos coinciden", () => {
  it("cada fuente «PP …» que se ofrece tiene sus archivos registrados, y al revés", () => {
    expect(DESIGN_OPTIONS.font.filter((f) => f.startsWith("PP ")).toSorted()).toEqual(Object.keys(LOCAL_FONTS).toSorted())
  })
})

// Estas pruebas solo corren donde estén los archivos de `fonts/` (no se suben al repositorio: licencia).
describe.skipIf(!Object.keys(LOCAL_FONTS).every(hasLocalFont))("fuentes de Pangram Pangram (solo en esta máquina)", () => {
  it("el CSS incrusta cada archivo y no hace falta la red", () => {
    for (const f of Object.keys(LOCAL_FONTS)) expect(localFontCss(f)).toContain("base64,")
  })
  for (const font of Object.keys(LOCAL_FONTS)) {
    it(`${font}: el PDF usa de verdad esa fuente y PDF y Word cumplen el formato ATS`, async () => {
      const d = { ...DEFAULT_DESIGN, font: font as typeof DEFAULT_DESIGN.font }
      const doc = buildAtsDoc(SAMPLE_CV)
      const r = await renderPdfFit(doc, d)
      const ex = await extractFile(r.pdf)
      expect(ex.fonts, font).toEqual([font.toLowerCase().replace(/\s+/g, "")])
      const reps = await Promise.all([
        verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) }),
        verifyAtsFile({ file: await renderAtsDocx(doc, d), fileName: atsFileName(doc, "docx"), cv: SAMPLE_CV, expectedText: atsToText(doc) }),
      ])
      const c = combineReports(reps)
      expect(c.percent, `${font}: ${JSON.stringify(reps.flatMap((x) => x.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)))}`).toBeGreaterThanOrEqual(90)
    }, 120_000)
  }
})
