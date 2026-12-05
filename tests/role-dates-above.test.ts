import { describe, expect, it } from "vitest"
import { renderAtsDocx } from "@/lib/ats/docx"
import { DEFAULT_DESIGN, parseDesign } from "@/lib/ats/design"
import { atsFileName } from "@/lib/ats/filename"
import { renderAtsHtml } from "@/lib/ats/html"
import { buildAtsDoc } from "@/lib/ats/model"
import { renderAtsPdf } from "@/lib/ats/pdf"
import { atsToText } from "@/lib/ats/text"
import { verifyAtsFile } from "@/lib/ats/verify"
import { cvSchema } from "@/lib/schemas/cv"

const cv = cvSchema.parse({
  header: { fullName: "Ana Pérez", email: "ana@mail.com", phone: "+57 300 000 0000", location: "Bogotá, CO", headline: "Product Designer" },
  summary: "Diseñadora de producto con experiencia en productos digitales.",
  experience: [
    { company: "Itti", role: "Senior Product Designer", startDate: "2024", endDate: "Actual", bullets: ["Lideré el rediseño del checkout."], groupId: "g", groupName: "Grupo Itti" },
    { company: "Monchis", role: "Product Designer", startDate: "2022", endDate: "2024", bullets: ["Diseñé el sistema de componentes."], groupId: "g", groupName: "Grupo Itti" },
    { company: "Gopass", role: "Diseñadora", startDate: "2020", endDate: "2022", bullets: ["Rediseñé la app móvil."] },
  ],
})

describe("fechas de cada puesto arriba", () => {
  it("el diseño por defecto las deja al final y el ajuste nuevo es válido", () => {
    expect(DEFAULT_DESIGN.roleDates).toBe("inline")
    expect(parseDesign({ roleDates: "above" }).roleDates).toBe("above")
    expect(parseDesign({ roleDates: "otra" }).roleDates).toBe("inline")
  })
  it("con «arriba»: las fechas en su línea y debajo «Cargo — Empresa»; sin él, como siempre", () => {
    const above = buildAtsDoc(cv, { datesAbove: true }).sections.find((s) => s.key === "experience")!.blocks.flatMap((b) => (b.kind === "entry" ? [b] : []))
    expect(above[0].dateLine).toMatch(/^2024 – /)
    expect(above[0].head).toBe("Senior Product Designer — Itti")
    const inline = buildAtsDoc(cv).sections.find((s) => s.key === "experience")!.blocks.flatMap((b) => (b.kind === "entry" ? [b] : []))
    expect(inline[0].dateLine).toBeUndefined()
    expect(inline[0].head).toMatch(/^Senior Product Designer — Itti \| 2024 – /)
  })
  it("también en los cargos agrupados (sangrados, con la línea vertical)", () => {
    const doc = buildAtsDoc(cv, { datesAbove: true, groupRoles: true })
    const blocks = doc.sections.find((s) => s.key === "experience")!.blocks.flatMap((b) => (b.kind === "entry" ? [b] : []))
    expect(blocks[0].head).toBe("Grupo Itti")
    expect(blocks[1].indent).toBe(true)
    expect(blocks[1].dateLine).toMatch(/^2024 – /)
    expect(blocks[1].head).toBe("Senior Product Designer — Itti")
    const html = renderAtsHtml(doc, { ...DEFAULT_DESIGN, groupRoles: "on", roleLine: "on", roleDates: "above" })
    expect(html).toContain('<p class="head when">2024')
    expect(html).toContain('<p class="head sub">Senior Product Designer — Itti</p>')
    expect(atsToText(doc)).toMatch(/Grupo Itti\n2024 – [^\n]+\nSenior Product Designer — Itti\n/)
  })
  it("un PDF y un Word reales con las fechas arriba cumplen ATS-E1 (fechas del puesto) y ATS-E2", async () => {
    const doc = buildAtsDoc(cv, { datesAbove: true })
    const { pdf } = await renderAtsPdf(doc)
    const docx = await renderAtsDocx(doc, DEFAULT_DESIGN)
    for (const [file, fmt] of [[pdf, "pdf"], [docx, "docx"]] as const) {
      const r = await verifyAtsFile({ file, fileName: atsFileName(doc, fmt), cv, expectedText: atsToText(doc) })
      expect(r.rules.find((x) => x.id === "ATS-E1")?.status, fmt).toBe("pass")
      expect(r.rules.find((x) => x.id === "ATS-E2")?.status, fmt).not.toBe("fail")
    }
  }, 90_000)
})

describe("fechas en un solo formato en todo el documento", () => {
  const mixed = cvSchema.parse({
    header: { fullName: "Ana Pérez", email: "ana@mail.com" },
    experience: [{ company: "Alfa", role: "Diseñadora", startDate: "09/2026", endDate: "11/2026", bullets: ["Hice algo."] }],
    education: [{ institution: "UNAL", degree: "Diseño", startDate: "2026", endDate: "2026", details: [] }],
    certifications: [{ name: "UX Certification", issuer: "NN/g", date: "2026-08" }, { name: "Curso", issuer: "Coursera", date: "Mar 2024" }, { name: "Antiguo", issuer: "X", date: "2022" }],
    volunteering: [{ organization: "ADPList", role: "Mentor", startDate: "2023-08", bullets: [] }],
    awards: [{ name: "Premio", date: "2025-12" }],
    publications: [{ title: "Artículo", date: "2024-03" }],
  })
  it("certificaciones, voluntariado, premios y publicaciones salen como «MM/AAAA» igual que los puestos", () => {
    const text = atsToText(buildAtsDoc(mixed))
    expect(text).toContain("UX Certification — NN/g — 08/2026")
    expect(text).toContain("Curso — Coursera — 03/2024")
    expect(text).toContain("Antiguo — X — 2022") // un año solo se queda como año
    expect(text).toContain("Mentor — ADPList | 08/2023")
    expect(text).toContain("Premio — 12/2025")
    expect(text).toContain("Artículo — 03/2024")
    expect(text).not.toMatch(/\d{4}-\d{2}/) // ya no queda «2026-08»
  })
  it("inicio y fin iguales se escriben una sola vez", () => {
    expect(atsToText(buildAtsDoc(mixed))).toContain("Diseño — UNAL | 2026")
    expect(atsToText(buildAtsDoc(mixed))).not.toContain("2026 – 2026")
  })
  it("con el ajuste de fechas rechazado, las fechas quedan como se escribieron", () => {
    const raw = atsToText(buildAtsDoc(mixed, { skip: new Set(["dates"]) }))
    expect(raw).toContain("UX Certification — NN/g — 2026-08")
  })
  it("un PDF real con fechas mezcladas en el CV cumple ATS-E2 (un solo formato)", async () => {
    const doc = buildAtsDoc(mixed)
    const { pdf } = await renderAtsPdf(doc)
    const r = await verifyAtsFile({ file: pdf, fileName: atsFileName(doc, "pdf"), cv: mixed, expectedText: atsToText(doc) })
    expect(r.rules.find((x) => x.id === "ATS-E2")?.status).toBe("pass")
  }, 60_000)
})

const cvp = cvSchema.parse({
  header: { fullName: "Ana Pérez", email: "ana@mail.com", phone: "+57 300 000 0000", location: "Bogotá, CO", headline: "Product Designer" },
  summary: "Diseñadora de producto con experiencia en productos digitales.",
  experience: [
    { company: "Ueno bank", role: "Semi Senior Product Designer", location: "Paraguay", startDate: "09/2026", endDate: "11/2026", description: "Entidad financiera paraguaya.", bullets: ["Diseñé 12 componentes."], groupId: "g", groupName: "ITTI S.A.E.C.A.", groupDescription: "ITTI es una empresa tecnológica paraguaya." },
    { company: "Monchis", role: "Semi Senior Product Designer", location: "Paraguay (remoto)", startDate: "08/2025", endDate: "09/2026", bullets: ["Rediseñé el historial de pedidos."], groupId: "g", groupName: "ITTI S.A.E.C.A.", groupDescription: "ITTI es una empresa tecnológica paraguaya." },
    { company: "Gopass", role: "Semi Senior Product Designer", location: "Colombia", startDate: "01/2024", endDate: "08/2025", bullets: ["Rediseñé la app."] },
  ],
})

describe("formato «Cargo | Empresa | Ciudad | fechas» en una línea", () => {
  const blocks = (opts: object) => buildAtsDoc(cvp, opts).sections.find((s) => s.key === "experience")!.blocks.flatMap((b) => (b.kind === "entry" ? [b] : []))
  it("una línea por puesto con « | », la empresa con su matriz entre paréntesis, sin encabezado ni sangría, y la descripción debajo", () => {
    const b = blocks({ pipeRoles: true, groupRoles: true, datesAbove: true }) // «agrupados» y «fechas arriba» no se aplican a este formato
    expect(b).toHaveLength(3)
    expect(b[0].head).toBe("Semi Senior Product Designer | Ueno bank (ITTI S.A.E.C.A.) | Paraguay | 09/2026 – 11/2026")
    expect(b[1].head).toBe("Semi Senior Product Designer | Monchis (ITTI S.A.E.C.A.) | Paraguay (remoto) | 08/2025 – 09/2026")
    expect(b[2].head).toBe("Semi Senior Product Designer | Gopass | Colombia | 01/2024 – 08/2025") // no es de ITTI
    expect(b.every((x) => !x.indent && !x.dateLine)).toBe(true)
    expect(b[0].lines).toEqual(["Entidad financiera paraguaya.", "ITTI es una empresa tecnológica paraguaya."]) // la del grupo, una sola vez, bajo el primer cargo
    expect(b[1].lines).toEqual([])
    expect(b[2].lines).toEqual([]) // Gopass no es de un grupo: sin paréntesis
  })
  it("un PDF y un Word reales en este formato cumplen ATS-E1 y ATS-S4 (orden cronológico inverso)", async () => {
    const doc = buildAtsDoc(cvp, { pipeRoles: true })
    const { pdf } = await renderAtsPdf(doc)
    const docx = await renderAtsDocx(doc, DEFAULT_DESIGN)
    for (const [file, fmt] of [[pdf, "pdf"], [docx, "docx"]] as const) {
      const r = await verifyAtsFile({ file, fileName: atsFileName(doc, fmt), cv: cvp, expectedText: atsToText(doc) })
      expect(r.rules.find((x) => x.id === "ATS-E1")?.status, fmt).toBe("pass")
      expect(r.rules.find((x) => x.id === "ATS-S4")?.status, fmt).toBe("pass")
      expect(r.rules.find((x) => x.id === "ATS-I1")?.status, `${fmt} ATS-I1`).toBe("pass")
    }
  }, 90_000)
})

describe("formato «Cargo arriba, empresa abajo»", () => {
  const stacked = () => buildAtsDoc(cvp, { roleFormat: "stacked", groupRoles: true, datesAbove: true }).sections.find((s) => s.key === "experience")!.blocks.flatMap((b) => (b.kind === "entry" ? [b] : []))
  it("el cargo solo arriba y debajo «Empresa (Matriz) | Ciudad | fechas»; el grupo se describe una sola vez", () => {
    const b = stacked()
    expect(b).toHaveLength(3)
    expect(b[0].head).toBe("Semi Senior Product Designer")
    expect(b[0].lines).toEqual(["Ueno bank (ITTI S.A.E.C.A.) | Paraguay | 09/2026 – 11/2026", "Entidad financiera paraguaya.", "ITTI es una empresa tecnológica paraguaya."])
    expect(b[1].lines).toEqual(["Monchis (ITTI S.A.E.C.A.) | Paraguay (remoto) | 08/2025 – 09/2026"])
    expect(b[2].lines).toEqual(["Gopass | Colombia | 01/2024 – 08/2025"]) // no es de un grupo
    expect(b.every((x) => !x.indent && !x.dateLine)).toBe(true)
  })
  it("un PDF y un Word reales cumplen E1, S4, I1 y E10 (los cargos se leen como cargos)", async () => {
    const doc = buildAtsDoc(cvp, { roleFormat: "stacked" })
    const { pdf } = await renderAtsPdf(doc)
    const docx = await renderAtsDocx(doc, DEFAULT_DESIGN)
    for (const [file, fmt] of [[pdf, "pdf"], [docx, "docx"]] as const) {
      const r = await verifyAtsFile({ file, fileName: atsFileName(doc, fmt), cv: cvp, expectedText: atsToText(doc) })
      for (const id of ["ATS-E1", "ATS-S4", "ATS-I1", "ATS-E10"]) expect(r.rules.find((x) => x.id === id)?.status, `${fmt} ${id}`).toBe("pass")
    }
  }, 90_000)
})
