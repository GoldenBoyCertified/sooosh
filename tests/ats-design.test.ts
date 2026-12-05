import { describe, expect, it } from "vitest"
import { DEFAULT_DESIGN, DESIGN_OPTIONS, designMetrics, parseDesign, type AtsDesign } from "@/lib/ats/design"
import { renderAtsDocx } from "@/lib/ats/docx"
import { atsFileName } from "@/lib/ats/filename"
import { renderAtsHtml } from "@/lib/ats/html"
import { buildAtsDoc } from "@/lib/ats/model"
import { renderAtsPdf } from "@/lib/ats/pdf"
import { atsToText } from "@/lib/ats/text"
import { combineReports, verifyAtsFile } from "@/lib/ats/verify"
import { cvSchema } from "@/lib/schemas/cv"
import { readZip } from "@/lib/ats/zip"

const cv = cvSchema.parse({
  header: { fullName: "Ana Zapata Núñez", headline: "Analista de datos", email: "ana@ejemplo.com", phone: "+57 300 000 0000", location: "Bogotá, Colombia" },
  summary: "Analista de datos con experiencia en reportes de ventas y consultas SQL. Trabaja con equipos comerciales.",
  experience: [
    { company: "Globex", role: "Analista Junior", startDate: "Ene 2018", endDate: "Dic 2020", bullets: ["Coordiné a 3 personas en la migración de informes.", "Automaticé reportes semanales en Excel."] },
    { company: "Initech", role: "Analista de Datos Senior", startDate: "Mar 2021", endDate: "Actual", bullets: ["Reduje en 30 % el tiempo de los reportes semanales.", "Construí tableros de ventas para la dirección."] },
  ],
  education: [{ institution: "Universidad Nacional", degree: "Licenciatura", field: "Estadística", startDate: "2013", endDate: "2017", details: [] }],
  skills: [{ category: "Herramientas", items: ["Excel", "SQL", "Power BI"] }],
})

describe("diseño de los CV (Ajustes)", () => {
  it("los valores por defecto son los de siempre", () => {
    expect(DEFAULT_DESIGN).toEqual({ font: "Times New Roman", bodyPt: 11, titleSize: "normal", headerAlign: "left", titleWeight: "bold", bulletIndent: "indent", groupRoles: "off", roleFormat: "dash", roleDates: "inline", roleLine: "off", roleDot: "filled", compact: "off", lineHeight: 1.35, marginMm: 20, sectionGap: "normal", headings: "bold", bullet: "•", paper: "A4", pages: "auto", keepTogether: false, footer: "none" })
    const m = designMetrics(DEFAULT_DESIGN)
    expect([m.namePt, m.headingPt, m.lineWord, m.marginTwips, m.gapTwips]).toEqual([16.5, 12.5, 270, 1134, 280])
  })
  it("lo que no es válido vuelve al valor por defecto, campo por campo", () => {
    expect(parseDesign(null)).toEqual(DEFAULT_DESIGN)
    expect(parseDesign({ font: "Comic Sans", bodyPt: 11, titleSize: "normal", headerAlign: "left", titleWeight: "bold", bulletIndent: "indent", groupRoles: "off", roleFormat: "dash", roleDates: "inline", roleLine: "off", roleDot: "filled", compact: "off", marginMm: 99, paper: "Letter" })).toEqual({ ...DEFAULT_DESIGN, bodyPt: 11, paper: "Letter" })
  })
  it("el HTML del PDF y el XML del Word aplican el diseño elegido", async () => {
    const d: AtsDesign = { font: "Times New Roman", bodyPt: 11, titleSize: "normal", headerAlign: "left", titleWeight: "bold", bulletIndent: "indent", groupRoles: "off", roleFormat: "dash", roleDates: "inline", roleLine: "off", roleDot: "filled", compact: "off", lineHeight: 1.45, marginMm: 25, sectionGap: "airy", headings: "upper", bullet: "–", paper: "Letter", pages: "auto", keepTogether: true, footer: "pages" }
    const doc = buildAtsDoc(cv, { headings: d.headings })
    const html = renderAtsHtml(doc, d)
    expect(html).toContain('font-family: "Times New Roman"')
    expect(html).toContain("font-size: 11pt")
    expect(html).toContain("line-height: 1.45")
    expect(html).toContain("size: Letter; margin: 25mm")
    expect(html).toContain("– Coordiné")
    expect(html).toContain("font-variant-ligatures: none")
    expect(doc.sections.every((s) => s.title === s.title.toUpperCase())).toBe(true)
    const z = readZip(await renderAtsDocx(doc, d))
    const xml = new TextDecoder().decode(z.get("word/document.xml")!)
    const styles = new TextDecoder().decode(z.get("word/styles.xml")!)
    const numbering = new TextDecoder().decode(z.get("word/numbering.xml")!)
    expect(xml).toContain('w:w="12240"') // Carta
    expect(xml).toContain('w:left="1417"') // 25 mm
    expect(styles).toContain("Times New Roman")
    expect(styles).toContain('w:sz w:val="22"') // 11 pt
    expect(numbering).toContain('w:lvlText w:val="–"')
  })
  it("las combinaciones extremas siguen cumpliendo el formato ATS (PDF y Word) y caben en 1–2 páginas", async () => {
    const combos: AtsDesign[] = [
      DEFAULT_DESIGN,
      { font: "Times New Roman", bodyPt: 10, titleSize: "normal", headerAlign: "left", titleWeight: "bold", bulletIndent: "indent", groupRoles: "off", roleFormat: "dash", roleDates: "inline", roleLine: "off", roleDot: "filled", compact: "off", lineHeight: 1.2, marginMm: 15, sectionGap: "compact", headings: "upper", bullet: "–", paper: "Letter", pages: "auto", keepTogether: true, footer: "pages" },
      { font: "Georgia", bodyPt: 12, titleSize: "normal", headerAlign: "left", titleWeight: "bold", bulletIndent: "indent", groupRoles: "off", roleFormat: "dash", roleDates: "inline", roleLine: "off", roleDot: "filled", compact: "off", lineHeight: 1.45, marginMm: 25, sectionGap: "airy", headings: "bold", bullet: "•", paper: "A4", pages: "auto", keepTogether: false, footer: "pages" },
      ...DESIGN_OPTIONS.font.map((font) => ({ ...DEFAULT_DESIGN, font })),
    ]
    for (const d of combos) {
      const doc = buildAtsDoc(cv, { headings: d.headings })
      const expected = atsToText(doc, d.bullet)
      const [{ pdf, pages }, docx] = await Promise.all([renderAtsPdf(doc, d), renderAtsDocx(doc, d)])
      const reps = await Promise.all([
        verifyAtsFile({ file: Buffer.from(pdf), fileName: atsFileName(doc, "pdf"), cv, expectedText: expected }),
        verifyAtsFile({ file: Buffer.from(docx), fileName: atsFileName(doc, "docx"), cv, expectedText: expected }),
      ])
      const fails = reps.flatMap((r) => r.rules.filter((x) => x.status === "fail").map((x) => x.id))
      expect(pages, JSON.stringify(d)).toBeLessThanOrEqual(2)
      expect(combineReports(reps).percent, `${JSON.stringify(d)} fallan: ${fails.join(",")}`).toBeGreaterThanOrEqual(90)
    }
  }, 240_000)
})
