import { describe, expect, it } from "vitest"
import { atsFileName } from "@/lib/ats/filename"
import { DEFAULT_DESIGN, LETTER_COUNTRIES, compactionSteps, paperForCountry, type AtsDesign } from "@/lib/ats/design"
import { buildAtsDoc } from "@/lib/ats/model"
import { renderAtsFiles } from "@/lib/ats/render"
import { atsToText } from "@/lib/ats/text"
import { combineReports, verifyAtsFile } from "@/lib/ats/verify"
import { readZip } from "@/lib/ats/zip"
import { cvSchema } from "@/lib/schemas/cv"
import { getDocumentProxy } from "unpdf"

const bullets = (n: number) => Array.from({ length: n }, (_, i) => `Coordiné el proyecto número ${i + 1} con el equipo de producto, definiendo prioridades y entregando cada versión a tiempo.`)
const cv = (jobs: number) =>
  cvSchema.parse({
    header: { fullName: "Ana Zapata Núñez", headline: "Analista de datos", email: "ana@ejemplo.com", phone: "+57 300 000 0000", location: "Bogotá, Colombia" },
    summary: "Analista de datos con experiencia en reportes de ventas y consultas SQL. Trabaja con equipos comerciales.",
    experience: Array.from({ length: jobs }, (_, i) => ({ company: `Empresa ${i + 1}`, role: `Analista ${i + 1}`, startDate: `${2022 - i * 2}`, endDate: `${2024 - i * 2}`, bullets: bullets(5) })),
    education: [{ institution: "Universidad Nacional", degree: "Licenciatura", field: "Estadística", startDate: "2013", endDate: "2017", details: [] }],
    skills: [{ category: "Herramientas", items: ["Excel", "SQL", "Power BI"] }],
  })
const pagesOf = async (pdf: Buffer) => (await getDocumentProxy(new Uint8Array(pdf))).numPages

describe("papel, hojas y pie de página", () => {
  it("el tamaño automático usa Carta donde CLDR la pone como principal y A4 en el resto", () => {
    for (const c of ["MX", "CO", "CL", "US", "CA", "VE", "co"]) expect(paperForCountry(c)).toBe("Letter")
    for (const c of ["ES", "AR", "PE", "UY", "BR", "EC", undefined, null]) expect(paperForCountry(c)).toBe("A4")
    expect(LETTER_COUNTRIES.size).toBe(14)
  })
  it("los pasos de compactación nunca salen de lo permitido ni hacen el diseño más amplio", () => {
    const steps = compactionSteps({ ...DEFAULT_DESIGN, bodyPt: 12, lineHeight: 1.45, marginMm: 25, sectionGap: "airy" })
    expect(steps[0]).toEqual({ ...DEFAULT_DESIGN, bodyPt: 12, lineHeight: 1.45, marginMm: 25, sectionGap: "airy" })
    const last = steps[steps.length - 1]
    expect([last.bodyPt, last.lineHeight, last.marginMm, last.sectionGap]).toEqual([10, 1.2, 15, "compact"])
    // un diseño ya compacto no se «descompacta»
    const compact = compactionSteps({ ...DEFAULT_DESIGN, bodyPt: 10, lineHeight: 1.2, marginMm: 15, sectionGap: "compact" })
    expect(compact).toHaveLength(1)
  })
  it("el pie «Página X de Y» sale en el PDF y en el Word y no rompe las reglas ATS (el verificador lo deja fuera)", async () => {
    const d: AtsDesign = { ...DEFAULT_DESIGN, footer: "pages", pages: "auto" }
    const doc = buildAtsDoc(cv(3))
    const { pdf, docx, pages } = await renderAtsFiles(doc, d)
    const proxy = await getDocumentProxy(new Uint8Array(pdf))
    const text = (await (await proxy.getPage(1)).getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" ")
    expect(text).toMatch(/Página\s*1\s*de\s*\d/)
    const xml = readZip(docx)
    expect([...xml.keys()].some((k) => /word\/footer\d*\.xml/.test(k))).toBe(true)
    const footer = new TextDecoder().decode([...xml.entries()].find(([k]) => /word\/footer\d*\.xml/.test(k))![1])
    expect(footer).toContain("PAGE")
    expect(footer).toContain("NUMPAGES")
    const expected = atsToText(doc)
    const reps = await Promise.all([
      verifyAtsFile({ file: pdf, fileName: atsFileName(doc, "pdf"), cv: cv(3), expectedText: expected }),
      verifyAtsFile({ file: docx, fileName: atsFileName(doc, "docx"), cv: cv(3), expectedText: expected }),
    ])
    const bad = reps.flatMap((r) => r.rules.filter((x) => x.status === "fail" && ["ATS-F3", "ATS-F5", "ATS-T2", "ATS-T3", "ATS-I1", "ATS-I2"].includes(x.id)).map((x) => x.id))
    expect(bad).toEqual([])
    expect(pages).toBeGreaterThanOrEqual(1)
  }, 120_000)
  it("«hasta dos hojas» compacta un CV que con el diseño elegido ocupa tres, y lo dice", async () => {
    const doc = buildAtsDoc(cv(6))
    const loose = await renderAtsFiles(doc, { ...DEFAULT_DESIGN, bodyPt: 11, lineHeight: 1.45, marginMm: 25, sectionGap: "airy" })
    expect(loose.pages).toBeGreaterThan(2)
    const two = await renderAtsFiles(doc, { ...DEFAULT_DESIGN, bodyPt: 11, lineHeight: 1.45, marginMm: 25, sectionGap: "airy", pages: "two", compact: "on" })
    expect(two.pages).toBeLessThan(loose.pages)
    expect(two.layout).toMatchObject({ target: "two", compacted: true })
    expect(two.layout.fitted).toBe(two.pages <= 2)
    expect(await pagesOf(two.pdf)).toBe(two.pages)
  }, 180_000)
  it("con «Ajustar para que quepan las hojas» en NO (lo normal), el diseño elegido no se toca: si no cabe, entrega las hojas que salen y avisa", async () => {
    const doc = buildAtsDoc(cv(6))
    const mine = { ...DEFAULT_DESIGN, bodyPt: 11 as const, lineHeight: 1.45 as const, marginMm: 25 as const, sectionGap: "airy" as const, pages: "two" as const }
    const r = await renderAtsFiles(doc, mine)
    expect(r.layout).toMatchObject({ target: "two", compacted: false })
    expect(r.layout.fitted).toBe(false)
    expect(r.pages).toBeGreaterThan(2)
    const loose = await renderAtsFiles(doc, { ...mine, pages: "auto" })
    expect(r.pages).toBe(loose.pages) // las mismas hojas que sin pedir límite: nada se ajustó
  }, 180_000)
  it("si no cabe ni con lo más compacto permitido, entrega el más compacto y avisa (fitted: false)", async () => {
    const doc = buildAtsDoc(cv(14))
    const one = await renderAtsFiles(doc, { ...DEFAULT_DESIGN, pages: "one", compact: "on" })
    expect(one.layout.fitted).toBe(false)
    expect(one.pages).toBeGreaterThan(1)
    const all = await renderAtsFiles(doc, { ...DEFAULT_DESIGN, pages: "auto" })
    expect(one.pages).toBeLessThanOrEqual(all.pages)
  }, 180_000)
  it("«no partir un puesto entre hojas» envuelve cada puesto en un bloque que no se parte", async () => {
    const { renderAtsHtml } = await import("@/lib/ats/html")
    const doc = buildAtsDoc(cv(2))
    expect(renderAtsHtml(doc, { ...DEFAULT_DESIGN, keepTogether: true })).toContain('<div class="entry">')
    expect(renderAtsHtml(doc, DEFAULT_DESIGN)).not.toContain('class="entry"')
  })
})
