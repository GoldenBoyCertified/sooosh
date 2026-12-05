import { readFileSync } from "node:fs"
import { it } from "vitest"
import { atsFileName } from "@/lib/ats/filename"
import { atsToText } from "@/lib/ats/text"
import { DEFAULT_DESIGN, DESIGN_OPTIONS, type AtsDesign } from "@/lib/ats/design"
import { renderAtsDocx } from "@/lib/ats/docx"
import { buildAtsDoc } from "@/lib/ats/model"
import { renderAtsPdf } from "@/lib/ats/pdf"
import { combineReports, verifyAtsFile } from "@/lib/ats/verify"
import { cvSchema } from "@/lib/schemas/cv"

/** Recorre el diseño: cada opción sola (una a la vez) y combinaciones extremas, con un CV real largo (BENCH_CV_JSON). Informa formato ATS, páginas y reglas que fallan. */
it("matriz de diseños", { timeout: 3_000_000 }, async () => {
  const cv = cvSchema.parse(JSON.parse(readFileSync(process.env.BENCH_CV_JSON!, "utf8")))
  const combos: [string, AtsDesign][] = [["por defecto", DEFAULT_DESIGN], ["pie de página", { ...DEFAULT_DESIGN, footer: "pages" }], ["no partir puestos", { ...DEFAULT_DESIGN, keepTogether: true }]]
  for (const key of Object.keys(DESIGN_OPTIONS) as (keyof typeof DESIGN_OPTIONS)[]) for (const v of DESIGN_OPTIONS[key]) if (v !== DEFAULT_DESIGN[key]) combos.push([`${key}=${v}`, { ...DEFAULT_DESIGN, [key]: v } as AtsDesign])
  combos.push(["extremo compacto", { font: "Times New Roman", bodyPt: 10, titleSize: "normal", headerAlign: "left", titleWeight: "bold", bulletIndent: "indent", groupRoles: "off", roleFormat: "dash", roleDates: "inline", roleLine: "off", roleDot: "filled", compact: "off", lineHeight: 1.2, marginMm: 15, sectionGap: "compact", headings: "upper", bullet: "–", paper: "Letter", pages: "auto", keepTogether: true, footer: "pages" }])
  combos.push(["extremo amplio", { font: "Georgia", bodyPt: 12, titleSize: "normal", headerAlign: "left", titleWeight: "bold", bulletIndent: "indent", groupRoles: "off", roleFormat: "dash", roleDates: "inline", roleLine: "off", roleDot: "filled", compact: "off", lineHeight: 1.45, marginMm: 25, sectionGap: "airy", headings: "bold", bullet: "•", paper: "A4", pages: "auto", keepTogether: false, footer: "pages" }])
  for (const [name, design] of combos) {
    const doc = buildAtsDoc(cv, { headings: design.headings })
    const expected = atsToText(doc, design.bullet)
    const [{ pdf, pages }, docx] = await Promise.all([renderAtsPdf(doc, design), renderAtsDocx(doc, design)])
    const reps = await Promise.all([
      verifyAtsFile({ file: Buffer.from(pdf), fileName: atsFileName(doc, "pdf"), cv, expectedText: expected }),
      verifyAtsFile({ file: Buffer.from(docx), fileName: atsFileName(doc, "docx"), cv, expectedText: expected }),
    ])
    const view = combineReports(reps)
    const fails = reps.flatMap((r, i) => r.rules.filter((x) => x.status === "fail").map((x) => `${i ? "docx" : "pdf"}:${x.id}`))
    console.log(`MTX ${name.padEnd(26)} formato ${String(view.percent).padStart(3)} % · páginas ${pages} · fallan: ${fails.join(", ") || "ninguna"}`)
  }
})
