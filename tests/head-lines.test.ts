import { describe, expect, it } from "vitest"
import { renderAtsHtml } from "@/lib/ats/html"
import { buildAtsDoc, headLines } from "@/lib/ats/model"
import { atsToText } from "@/lib/ats/text"
import { renderAtsDocx } from "@/lib/ats/docx"
import { renderAtsPdf } from "@/lib/ats/pdf"
import { atsFileName } from "@/lib/ats/filename"
import { verifyAtsFile } from "@/lib/ats/verify"
import { DEFAULT_DESIGN } from "@/lib/ats/design"
import { cvSchema } from "@/lib/schemas/cv"

const cv = cvSchema.parse({
  header: { fullName: "Ana Pérez", headline: "Product Designer", taglines: ["Design Systems", "UX Research", "Figma"], email: "ana@mail.com", phone: "+57 300 000 0000", location: "Bogotá, CO" },
  summary: "Diseñadora de producto con experiencia en productos digitales.",
  experience: [{ company: "Alfa", role: "Product Designer", startDate: "2020", endDate: "2023", bullets: ["Lideré el rediseño del checkout."] }],
})

describe("título profesional y titulares en líneas distintas", () => {
  it("el documento trae el título en su línea y los titulares en la siguiente", () => {
    const doc = buildAtsDoc(cv)
    expect(headLines(doc)).toEqual(["Product Designer", "Design Systems | UX Research | Figma"])
    expect(atsToText(doc).split("\n").slice(0, 4)).toEqual(["Ana Pérez", "Product Designer", "Design Systems | UX Research | Figma", doc.contact])
    const html = renderAtsHtml(doc, DEFAULT_DESIGN)
    expect(html).toContain("<p>Product Designer</p><p>Design Systems | UX Research | Figma</p>")
  })
  it("sin titulares o sin título, una sola línea; un documento guardado antes (sin separación) se ve como antes", () => {
    expect(headLines(buildAtsDoc({ ...cv, header: { ...cv.header, taglines: [] } }))).toEqual(["Product Designer"])
    expect(headLines(buildAtsDoc({ ...cv, header: { ...cv.header, headline: undefined } }))).toEqual(["Design Systems | UX Research | Figma"])
    expect(headLines({ headline: "Antes | Una línea" })).toEqual(["Antes | Una línea"])
  })
  it("un título con « | » y sin titulares escritos se separa como lo hace el formulario", () => {
    const old = cvSchema.parse({ header: { fullName: "Ana", headline: "Product Designer | Design Systems | UX" } })
    expect(headLines(buildAtsDoc(old))).toEqual(["Product Designer", "Design Systems | UX"])
  })
  it("un PDF y un Word reales cumplen ATS-K1 y ATS-K2 con el título y los titulares en líneas aparte, aun con titulares largos", async () => {
    const long = { ...cv, header: { ...cv.header, taglines: ["AI-Assisted Design Workflows", "UX Research Synthesis", "Rapid Prototyping", "Design Systems", "Product Discovery & Strategy", "Figma Passionate"] } }
    const doc = buildAtsDoc(long)
    const { pdf } = await renderAtsPdf(doc)
    const docx = await renderAtsDocx(doc, DEFAULT_DESIGN)
    for (const [file, fmt] of [[pdf, "pdf"], [docx, "docx"]] as const) {
      const r = await verifyAtsFile({ file, fileName: atsFileName(doc, fmt), cv: long, expectedText: atsToText(doc) })
      expect(r.rules.find((x) => x.id === "ATS-K1")?.status, fmt).toBe("pass")
      expect(r.rules.find((x) => x.id === "ATS-K2")?.status, fmt).toBe("pass")
    }
  }, 90_000)

  it("las habilidades van antes de la educación y la categoría de cada grupo va en negrita (el texto es el mismo)", () => {
    const withSkills = cvSchema.parse({
      header: { fullName: "Ana Pérez", email: "ana@mail.com" },
      experience: [{ company: "Alfa", role: "Diseñadora", startDate: "2020", bullets: ["Hice algo."] }],
      education: [{ institution: "UNAL", degree: "Diseño", details: [] }],
      skills: [{ category: "Diseño", items: ["Figma", "Research"] }, { items: ["Inglés B2"] }],
    })
    const doc = buildAtsDoc(withSkills)
    expect(doc.sections.map((s) => s.key)).toEqual(["experience", "skills", "education"])
    const html = renderAtsHtml(doc, DEFAULT_DESIGN)
    expect(html).toContain('<span class="lab">Diseño:</span> Figma, Research')
    expect(html).toContain("<p>Inglés B2</p>") // sin categoría, sin negrita
    expect(atsToText(doc)).toContain("Diseño: Figma, Research") // el texto no cambia
  })
})
