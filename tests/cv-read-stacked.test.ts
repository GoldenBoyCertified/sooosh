import { describe, expect, it, vi } from "vitest"

// Sin modelo: si el lector determinista falla, el pipeline lo intentaría con la IA (varios minutos) y aquí fallaría.
vi.mock("@/lib/ai", async (orig) => ({ ...((await orig()) as object), getProvider: () => ({ generateStructured: async () => { throw new Error("sin modelo") } }) }))
vi.mock("@/lib/ai/parse-cv", () => ({ parseCvText: async () => { throw new Error("no debe usarse la lectura clásica") } }))

import { buildAtsDoc } from "@/lib/ats/model"
import { atsToText } from "@/lib/ats/text"
import { parseJobHead } from "@/lib/cv/heads"
import { runCvPipeline } from "@/lib/cv/pipeline"
import { cvSchema } from "@/lib/schemas/cv"

describe("leer un CV con el formato «Cargo arriba, empresa abajo»", () => {
  it("una lista de lugares corta es la ubicación; una descripción que nombra países NO lo es", () => {
    const h = parseJobHead([
      "UX/UI Designer Junior",
      "Zurich Seguros LATAM | Ecuador, Panamá, Colombia | 04/2016 – 12/2017",
      "Aseguradora global con operación en Ecuador, Panamá y Colombia, enfocada en seguros de vida y salud para empresas y personas",
    ])
    expect(h).toMatchObject({ role: "UX/UI Designer Junior", company: "Zurich Seguros LATAM", location: "Ecuador, Panamá, Colombia", confident: true })
    const long = parseJobHead(["Diseñadora", "Itti", "Empresa tecnológica con presencia en Paraguay, Colombia, Ecuador, Perú, Chile, Argentina y México"])
    expect(long.location).toBeUndefined()
  })

  it("los paréntesis se conservan y una ciudad o país solo se reconoce como ubicación", () => {
    expect(parseJobHead(["Semi Senior Product Designer", "Ueno bank (ITTI S.A.E.C.A) | Paraguay (remoto) | 09/2026 – 11/2026", "Entidad financiera paraguaya."])).toMatchObject({ company: "Ueno bank (ITTI S.A.E.C.A)", location: "Paraguay (remoto)", confident: true })
    expect(parseJobHead(["Semi Senior Product Designer", "Gopass | Colombia | 01/2024 – 07/2025"])).toMatchObject({ company: "Gopass", location: "Colombia" })
    // una sola línea: «Cargo | Empresa | Ciudad | fechas» y «Cargo — Empresa, Ciudad | fechas»
    expect(parseJobHead(["Product Designer | Gopass | Colombia | 01/2024 – 07/2025"])).toMatchObject({ role: "Product Designer", company: "Gopass", location: "Colombia" })
    expect(parseJobHead(["Product Designer — Gopass, Bogotá | 01/2024 – 07/2025"])).toMatchObject({ role: "Product Designer", company: "Gopass", location: "Bogotá" })
    // fechas entre paréntesis se siguen quitando
    expect(parseJobHead(["Analista de datos (2020 – 2022)", "Itti"])).toMatchObject({ role: "Analista de datos", company: "Itti" })
  })

  it("el CV generado por la app se lee de nuevo SIN el modelo (lectura estructurada, sin la lectura clásica de varios minutos)", async () => {
    const cv = cvSchema.parse({
      header: { fullName: "Ana Pérez", email: "ana@mail.com", phone: "+57 300 000 0000", location: "Bogotá, CO", headline: "Product Designer" },
      summary: "Diseñadora de producto con experiencia en productos digitales. Trabajo con equipos de desarrollo y negocio.",
      experience: [
        { company: "Ueno bank", role: "Semi Senior Product Designer", location: "Paraguay (remoto)", startDate: "09/2026", endDate: "11/2026", description: "Entidad financiera paraguaya.", bullets: ["Diseñé 12 componentes para la sección de rentabilidad."], groupId: "g", groupName: "ITTI S.A.E.C.A" },
        { company: "Monchis", role: "Semi Senior Product Designer", location: "Paraguay (remoto)", startDate: "08/2025", endDate: "08/2026", bullets: ["Medí y escalé el design system en tres squads."], groupId: "g", groupName: "ITTI S.A.E.C.A" },
        { company: "Zurich Seguros LATAM", role: "UX/UI Designer Junior", location: "Ecuador, Panamá, Colombia", startDate: "04/2016", endDate: "12/2017", description: "Aseguradora global con operación en Ecuador, Panamá y Colombia, enfocada en seguros de vida y salud para empresas y personas.", bullets: ["Diseñé el portal de autogestión de pólizas para clientes."] },
      ],
      education: [{ institution: "Universidad Jorge Tadeo Lozano, Bogotá", degree: "Ingeniería de Sistemas y Diseño Interactivo (Pregrado)", startDate: "2018", endDate: "2022", details: [] }],
      skills: [{ category: "Diseño", items: ["Figma", "Design systems"] }],
    })
    for (const roleFormat of ["stacked", "pipes", "dash"] as const) {
      const text = atsToText(buildAtsDoc(cv, { roleFormat, groupRoles: roleFormat === "dash" }))
      const r = await runCvPipeline(text)
      expect(r.method, roleFormat).toBe("estructurado")
      expect(r.cv.experience.map((e) => e.company), roleFormat).toEqual(expect.arrayContaining(["Zurich Seguros LATAM"]))
      expect(r.cv.experience.find((e) => e.role.startsWith("UX/UI"))?.location, roleFormat).toBe("Ecuador, Panamá, Colombia")
      expect(r.cv.experience.every((e) => (e.location ?? "").length <= 120), roleFormat).toBe(true)
      if (roleFormat === "stacked") expect(r.cv.experience.find((e) => e.company.startsWith("Ueno"))).toMatchObject({ company: "Ueno bank (ITTI S.A.E.C.A)", location: "Paraguay (remoto)" })
    }
  }, 60_000)
})
