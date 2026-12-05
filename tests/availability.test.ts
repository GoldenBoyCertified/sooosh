import { describe, expect, it } from "vitest"
import { renderAtsDocx } from "@/lib/ats/docx"
import { DEFAULT_DESIGN } from "@/lib/ats/design"
import { atsFileName } from "@/lib/ats/filename"
import { buildAtsDoc } from "@/lib/ats/model"
import { renderAtsPdf } from "@/lib/ats/pdf"
import { atsToText } from "@/lib/ats/text"
import { verifyAtsFile } from "@/lib/ats/verify"
import { availabilityLines, hasAvailability, readAvailability } from "@/lib/cv/availability"
import { readCvJson, summarizeCv } from "@/lib/cv/json-import"
import { cvJsonBlob } from "@/lib/cv/json-export"
import { cvSchema, type CVAvailability } from "@/lib/schemas/cv"

const FULL: CVAvailability = { start: "immediate", modality: ["hybrid", "remote"], schedule: ["full_time"], contract: ["contractor", "freelance"], timezone: "UTC-5", relocation: true, workAuth: "Autorizado para trabajar en Colombia" }
const base = {
  header: { fullName: "Ana Pérez", email: "ana@mail.com", phone: "+57 300 000 0000", location: "Bogotá, CO", headline: "Product Designer" },
  summary: "Diseñadora de producto con experiencia en productos digitales. Trabajo con equipos de desarrollo y negocio.",
  experience: [{ company: "Itti", role: "Senior Product Designer", location: "Paraguay", startDate: "03/2021", endDate: "11/2026", bullets: ["Lideré el rediseño del checkout."] }],
  education: [{ institution: "Universidad Nacional", degree: "Diseño", startDate: "2012", endDate: "2017", details: [] }],
  skills: [{ category: "Diseño", items: ["Figma"] }],
}
const cv = cvSchema.parse({ ...base, availability: FULL })

describe("Disponibilidad · una frase corrida", () => {
  it("una sola frase con comas y «y», sin asteriscos, solo con lo elegido, en un orden fijo y en el idioma del documento", () => {
    expect(availabilityLines({ start: "immediate", modality: ["hybrid"], schedule: ["full_time"], contract: ["contractor"] }, "es", undefined, "Bogotá, CO")).toEqual(["Disponibilidad inmediata, modalidad híbrida desde Bogotá, CO, a tiempo completo y como contractor (B2B)."])
    expect(availabilityLines(FULL, "es", undefined, "Bogotá, CO")).toEqual([
      "Disponibilidad inmediata, modalidad remota o híbrida desde Bogotá, CO (UTC-5), a tiempo completo, como freelance / independiente o contractor (B2B), disponible para reubicación y Autorizado para trabajar en Colombia.",
    ])
    expect(availabilityLines({ modality: ["remote"], schedule: [], contract: ["contractor"] }, "es", undefined, "Bogotá, Colombia")).toEqual(["Modalidad remota desde Bogotá, Colombia y como contractor (B2B)."])
    expect(availabilityLines({ start: "immediate", modality: ["remote"], schedule: ["full_time"], contract: ["contractor"] }, "en", undefined, "Bogotá, Colombia")).toEqual(["Available immediately, remote from Bogotá, Colombia, full-time and as independent contractor (B2B)."])
  })
  it("«desde una fecha» usa el formateador de fechas; solo presencial dice «en»; sin ciudad no inventa una", () => {
    expect(availabilityLines({ start: "date", startDate: "2026-09", modality: ["remote"], schedule: [], contract: [] }, "es", (d) => d.replace(/^(\d{4})-(\d{2})$/, "$2/$1"))).toEqual(["Disponible desde 09/2026 y modalidad remota."])
    expect(availabilityLines({ modality: ["onsite"], schedule: [], contract: [] }, "es", undefined, "Bogotá")).toEqual(["Modalidad presencial en Bogotá."])
    expect(availabilityLines({ timezone: "UTC-5", modality: [], schedule: [], contract: [] }, "es")).toEqual(["Zona horaria UTC-5."])
  })
  it("oculta: no se imprime ni en el CV, pero lo elegido se conserva", () => {
    expect(availabilityLines({ ...FULL, hidden: true }, "es", undefined, "Bogotá, CO")).toEqual([])
    const hidden = cvSchema.parse({ ...base, availability: { ...FULL, hidden: true } })
    expect(atsToText(buildAtsDoc(hidden))).not.toContain("Disponibilidad inmediata")
    expect(hidden.availability).toMatchObject({ start: "immediate", contract: ["contractor", "freelance"], hidden: true })
  })
  it("sin nada elegido no hay línea; «no» (false) no se imprime", () => {
    expect(hasAvailability(undefined)).toBe(false)
    expect(hasAvailability({ modality: [], schedule: [], contract: [], relocation: false, timezone: "  " })).toBe(false)
    expect(availabilityLines({ modality: [], schedule: [], contract: [], travel: false }, "es")).toEqual([])
  })
})

describe("Disponibilidad · documento ATS", () => {
  it("va como último párrafo del resumen, sin título propio; vacía no aparece; sin resumen, bajo «Disponibilidad»", () => {
    const doc = buildAtsDoc(cv)
    expect(doc.sections.some((s) => s.key === "availability")).toBe(false)
    const sum = doc.sections.find((s) => s.key === "summary")!.blocks
    expect(sum).toHaveLength(2)
    expect(sum[1]).toMatchObject({ kind: "para", text: expect.stringContaining("Disponibilidad inmediata, modalidad remota o híbrida desde Bogotá, CO (UTC-5)") })
    expect(atsToText(doc)).not.toContain("**")
    const noSummary = buildAtsDoc(cvSchema.parse({ ...base, summary: undefined, availability: FULL }), { summary: "" })
    expect(noSummary.sections.find((s) => s.key === "availability")?.title).toBe("Disponibilidad")
    expect(buildAtsDoc(cvSchema.parse(base)).sections.find((s) => s.key === "summary")!.blocks).toHaveLength(1)
  })
  it("un PDF y un Word reales con la línea cumplen S1, S3, S5 e I1 y ninguna otra regla cambia por la línea (todo sale del CV)", async () => {
    const doc = buildAtsDoc(cv)
    const { pdf } = await renderAtsPdf(doc)
    const docx = await renderAtsDocx(doc, DEFAULT_DESIGN)
    for (const [file, fmt] of [[pdf, "pdf"], [docx, "docx"]] as const) {
      const r = await verifyAtsFile({ file, fileName: atsFileName(doc, fmt), cv, expectedText: atsToText(doc) })
      for (const id of ["ATS-S1", "ATS-S5", "ATS-I1"]) expect(r.rules.find((x) => x.id === id)?.status, `${fmt} ${id}`).toBe("pass")
      expect(r.rules.find((x) => x.id === "ATS-S3")?.status, `${fmt} ATS-S3`).not.toBe("fail")
      // Ninguna otra regla cambia por tener la línea final (la última sección no la lee).
      const plain = buildAtsDoc(cvSchema.parse(base))
      const without = await verifyAtsFile({ file: fmt === "pdf" ? (await renderAtsPdf(plain)).pdf : await renderAtsDocx(plain, DEFAULT_DESIGN), fileName: atsFileName(plain, fmt), cv: cvSchema.parse(base), expectedText: atsToText(plain) })
      const status = (rep: typeof r) => Object.fromEntries(rep.rules.map((x) => [x.id, x.status]))
      expect(status(r), fmt).toEqual(status(without))
    }
  }, 90_000)
})

describe("Disponibilidad · datos", () => {
  it("el esquema rechaza opciones que no existen y acepta un perfil sin la sección", () => {
    expect(cvSchema.safeParse({ ...base, availability: { modality: ["nube"] } }).success).toBe(false)
    expect(cvSchema.safeParse(base).success).toBe(true)
  })
  it("Exportar JSON → Importar JSON conserva la disponibilidad", () => {
    return (async () => {
      const { blob } = cvJsonBlob(cv)
      const r = readCvJson(await blob.text())
      expect(r.ok && r.cv.availability).toEqual(cv.availability)
      expect(r.ok && summarizeCv(r.cv).some((l) => l.startsWith("Disponibilidad: Disponibilidad inmediata"))).toBe(true)
    })()
  })
  it("lee una disponibilidad de un JSON cualquiera (claves y valores en español o inglés)", () => {
    expect(readAvailability({ Modalidad: ["Remoto", "Híbrido"], Horario: "Full-time", "Tipo de contrato": "Independiente / B2B", "Zona horaria": "UTC-5", Reubicación: "Sí", Inicio: "Inmediata" })).toEqual({
      start: "immediate", startDate: undefined, modality: ["remote", "hybrid"], schedule: ["full_time"], contract: ["freelance", "contractor"], timezone: "UTC-5", relocation: true, travel: undefined, workAuth: undefined,
    })
    expect(readAvailability({ inicio: "09/2026" })?.start).toBe("date")
    expect(readAvailability({ nada: 1 })).toBeUndefined()
    const r = readCvJson(JSON.stringify({ nombre: "Ana Pérez", experiencia: [{ empresa: "Itti", cargo: "Diseñadora" }], disponibilidad: { modalidad: "remoto", contrato: "freelance" } }))
    expect(r.ok && r.cv.availability).toMatchObject({ modality: ["remote"], contract: ["freelance"] })
    expect(r.ok && r.ignored).not.toContain("disponibilidad")
  })
})
