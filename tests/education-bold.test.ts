import { describe, expect, it } from "vitest"
import { renderAtsDocx } from "@/lib/ats/docx"
import { DEFAULT_DESIGN } from "@/lib/ats/design"
import { atsFileName } from "@/lib/ats/filename"
import { renderAtsHtml } from "@/lib/ats/html"
import { buildAtsDoc } from "@/lib/ats/model"
import { renderAtsPdf } from "@/lib/ats/pdf"
import { atsToText } from "@/lib/ats/text"
import { verifyAtsFile } from "@/lib/ats/verify"
import { cvSchema } from "@/lib/schemas/cv"

const cv = cvSchema.parse({
  header: { fullName: "Ana Pérez", email: "ana@mail.com", phone: "+57 300 000 0000", location: "Bogotá, CO", headline: "Product Designer" },
  summary: "Diseñadora de producto con experiencia en productos digitales. Trabajo con equipos de desarrollo y negocio.",
  experience: [{ company: "Itti", role: "Senior Product Designer", startDate: "03/2021", endDate: "11/2026", bullets: ["Lideré el rediseño del checkout."] }],
  education: [
    { institution: "Universidad Jorge Tadeo Lozano", degree: "Profesional en Ingeniería de sistemas", field: "Tecnología & Diseño", startDate: "2018", endDate: "2022", details: [] },
    { institution: "IXDF", degree: "Human-Centered Design", startDate: "2026", details: [] },
  ],
  skills: [{ category: "Diseño", items: ["Figma"] }],
})

describe("Educación: solo el título en negrita", () => {
  const doc = buildAtsDoc(cv)
  const edu = doc.sections.find((s) => s.key === "education")!.blocks
  it("el modelo marca como negrita solo el título; el texto de la línea no cambia", () => {
    expect(edu.find((b) => b.kind === "entry" && b.head.startsWith("Profesional"))).toMatchObject({ boldHead: "Profesional en Ingeniería de sistemas, Tecnología & Diseño", head: "Profesional en Ingeniería de sistemas, Tecnología & Diseño — Universidad Jorge Tadeo Lozano | 2018 – 2022" })
    expect(atsToText(doc)).toContain("Profesional en Ingeniería de sistemas, Tecnología & Diseño — Universidad Jorge Tadeo Lozano | 2018 – 2022")
  })
  it("el HTML pone en negrita el título y deja la institución y las fechas en normal; la experiencia sigue toda en negrita", () => {
    const html = renderAtsHtml(doc)
    expect(html).toContain('<p class="head part"><span class="lab">Profesional en Ingeniería de sistemas, Tecnología &amp; Diseño</span> — Universidad Jorge Tadeo Lozano | 2018 – 2022</p>')
    expect(html).toMatch(/<p class="head">Senior Product Designer/)
  })
  it("un PDF y un Word reales siguen cumpliendo el formato de educación (E7) y lo mismo que sin el estilo", async () => {
    const { pdf } = await renderAtsPdf(doc)
    const docx = await renderAtsDocx(doc, DEFAULT_DESIGN)
    for (const [file, fmt] of [[pdf, "pdf"], [docx, "docx"]] as const) {
      const r = await verifyAtsFile({ file, fileName: atsFileName(doc, fmt), cv, expectedText: atsToText(doc) })
      for (const id of ["ATS-E7", "ATS-S1", "ATS-I2"]) expect(r.rules.find((x) => x.id === id)?.status, `${fmt} ${id}`).toBe("pass")
    }
  }, 90_000)
})
