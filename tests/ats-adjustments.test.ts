import { describe, expect, it } from "vitest"
import { detectAdjustments } from "@/lib/ats/adjustments"
import { ADJUSTMENT_IDS, buildAtsDoc } from "@/lib/ats/model"
import { cvSchema } from "@/lib/schemas/cv"
import { DEFAULT_DESIGN } from "@/lib/ats/design"
import { renderAtsHtml as atsHtml } from "@/lib/ats/html"

const cv = cvSchema.parse({
  header: { fullName: "Ana Pérez", email: "ana@mail.com" },
  experience: [
    { company: "Alfa", role: "Sr. Designer", startDate: "Mar 2019", endDate: "Jun 2020", bullets: ["Diseñé el sistema de componentes."] },
    { company: "Beta", role: "Product Designer", startDate: "2022", endDate: "Actual", bullets: ["Lideré el rediseño del checkout."] },
  ],
})

describe("ajustes que se aceptan o rechazan", () => {
  it("solo ofrece los que cambian algo en este CV, con un antes y un después reales", () => {
    const found = detectAdjustments({ cv })
    const ids = found.map((a) => a.id)
    expect(ids).toContain("titles")
    expect(ids).toContain("order")
    expect(ids).toContain("dates")
    expect(ids).not.toContain("dedupe")
    const titles = found.find((a) => a.id === "titles")!
    expect(titles.before).toContain("Sr. Designer")
    expect(titles.after).toContain("Senior Designer")
  })
  it("rechazar un ajuste deja ese contenido como venía; los demás se aplican", () => {
    const withAll = buildAtsDoc(cv)
    const noTitles = buildAtsDoc(cv, { skip: new Set(["titles"]) })
    const heads = (d: typeof withAll) => d.sections.find((s) => s.key === "experience")!.blocks.map((b) => (b.kind === "entry" ? b.head : ""))
    expect(heads(withAll).join()).toContain("Senior Designer")
    expect(heads(noTitles).join()).toContain("Sr. Designer")
    expect(heads(noTitles)[0]).toContain("Product Designer") // el orden sigue aplicado
  })
  it("con todos rechazados queda el CV tal cual (sin fechas reescritas ni reorden)", () => {
    const raw = buildAtsDoc(cv, { skip: new Set(ADJUSTMENT_IDS) })
    const heads = raw.sections.find((s) => s.key === "experience")!.blocks.map((b) => (b.kind === "entry" ? b.head : ""))
    expect(heads[0]).toContain("Sr. Designer")
    expect(heads[0]).toContain("Mar 2019 – Jun 2020")
  })
  it("un resumen con párrafos conserva sus párrafos (y espacio entre ellos) al dibujar tal como lo escribiste; la versión ATS lo junta", () => {
    const withParas = { ...cv, summary: "Primer párrafo del resumen.\n\nSegundo párrafo del resumen.\n\nTercero." }
    const raw = buildAtsDoc(withParas, { skip: new Set(ADJUSTMENT_IDS) })
    const paras = raw.sections.find((x) => x.key === "summary")!.blocks
    expect(paras.map((b) => (b.kind === "para" ? b.text : ""))).toEqual(["Primer párrafo del resumen.", "Segundo párrafo del resumen.", "Tercero."])
    expect(atsHtml(raw, DEFAULT_DESIGN)).toContain('<p class="gap">Primer párrafo del resumen.</p>')
    expect(atsHtml(raw, DEFAULT_DESIGN)).toContain("<p>Tercero.</p>") // el último no lleva espacio extra
    expect(buildAtsDoc(withParas).sections.find((x) => x.key === "summary")!.blocks).toHaveLength(1)
  })
  it("los enlaces salen sin «https://» ni «/» final", () => {
    const withLinks = { ...cv, header: { ...cv.header, links: [{ label: "LinkedIn", url: "https://linkedin.com/in/ana/" }, { label: "Web", url: "http://ana.design" }, { label: "Behance", url: "behance.net/ana" }] } }
    expect(buildAtsDoc(withLinks).contact).toBe("ana@mail.com | linkedin.com/in/ana | ana.design | behance.net/ana")
  })
})
