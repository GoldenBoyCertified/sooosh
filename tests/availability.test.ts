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
  summary: "Diseñadora de producto con experiencia en productos digitales.",
  experience: [{ company: "Itti", role: "Senior Product Designer", location: "Paraguay", startDate: "03/2021", endDate: "11/2026", bullets: ["Lideré el rediseño del checkout."] }],
  education: [{ institution: "Universidad Nacional", degree: "Diseño", startDate: "2012", endDate: "2017", details: [] }],
  skills: [{ category: "Diseño", items: ["Figma"] }],
}
const cv = cvSchema.parse({ ...base, availability: FULL })

describe("Disponibilidad · líneas", () => {
  it("escribe solo lo elegido, en un orden fijo (no el de los clics) y en el idioma del documento", () => {
    expect(availabilityLines(FULL, "es")).toEqual([
      "Inicio: inmediato | Modalidad: remoto, híbrido | Horario: tiempo completo",
      "Contrato: freelance / independiente, contractor (B2B)",
      "Zona horaria: UTC-5 | Reubicación: sí | Autorización de trabajo: Autorizado para trabajar en Colombia",
    ])
    expect(availabilityLines(FULL, "en")[0]).toBe("Start: immediate | Work mode: remote, hybrid | Schedule: full-time")
    expect(availabilityLines(FULL, "en")[1]).toBe("Contract: freelance, independent contractor (B2B)")
  })
  it("«desde una fecha» usa el formateador de fechas; sin la fecha no escribe el inicio", () => {
    expect(availabilityLines({ start: "date", startDate: "2026-09", modality: ["remote"], schedule: [], contract: [] }, "es", (d) => d.replace(/^(\d{4})-(\d{2})$/, "$2/$1"))).toEqual(["Inicio: desde 09/2026 | Modalidad: remoto"])
    expect(availabilityLines({ start: "date", modality: ["remote"], schedule: [], contract: [] }, "es")).toEqual(["Modalidad: remoto"])
  })
  it("sin nada elegido no hay sección; «no» (false) no se imprime", () => {
    expect(hasAvailability(undefined)).toBe(false)
    expect(hasAvailability({ modality: [], schedule: [], contract: [], relocation: false, timezone: "  " })).toBe(false)
    expect(availabilityLines({ modality: [], schedule: [], contract: [], travel: false }, "es")).toEqual([])
  })
})

describe("Disponibilidad · documento ATS", () => {
  it("va justo después del resumen, con su título estándar, y no aparece si está vacía", () => {
    const keys = buildAtsDoc(cv).sections.map((s) => s.key)
    expect(keys.slice(0, 3)).toEqual(["summary", "availability", "experience"])
    expect(buildAtsDoc(cv).sections[1].title).toBe("Disponibilidad")
    expect(buildAtsDoc(cvSchema.parse(base)).sections.some((s) => s.key === "availability")).toBe(false)
    expect(buildAtsDoc(cv, { lang: "en" }).sections[1].title).toBe("Availability")
    expect(atsToText(buildAtsDoc(cv))).toContain("Contrato: freelance / independiente, contractor (B2B)")
  })
  it("un PDF y un Word reales con la sección cumplen títulos (S1), orden (S5) y «todo sale del CV» (I1)", async () => {
    const doc = buildAtsDoc(cv)
    const { pdf } = await renderAtsPdf(doc)
    const docx = await renderAtsDocx(doc, DEFAULT_DESIGN)
    for (const [file, fmt] of [[pdf, "pdf"], [docx, "docx"]] as const) {
      const r = await verifyAtsFile({ file, fileName: atsFileName(doc, fmt), cv, expectedText: atsToText(doc) })
      for (const id of ["ATS-S1", "ATS-S5", "ATS-I1"]) expect(r.rules.find((x) => x.id === id)?.status, `${fmt} ${id}`).toBe("pass")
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
      expect(r.ok && summarizeCv(r.cv).some((l) => l.startsWith("Disponibilidad: Inicio: inmediato"))).toBe(true)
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
