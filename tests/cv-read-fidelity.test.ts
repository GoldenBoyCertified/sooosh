import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/ai", async (orig) => ({ ...((await orig()) as object), getProvider: () => ({ generateStructured: async () => { throw new Error("sin modelo") } }) }))
vi.mock("@/lib/ai/parse-cv", () => ({ parseCvText: async () => { throw new Error("no debe usarse la lectura clásica") } }))

import { splitExperienceBlocks } from "@/lib/cv/blocks"
import { availabilityLines, takeAvailability } from "@/lib/cv/availability"
import { heuristicIdentity, runCvPipeline } from "@/lib/cv/pipeline"
import type { CVAvailability } from "@/lib/schemas/cv"

const TEXT = `JUAN BUITRAGO
Semi Senior Product Designer
AI-Assisted Design Workflows | Design Systems | Figma Passionate | UX/UI | Research | Product Strategy
Bogotá, CO | +57 319 220 0959 | juan@outlook.com | linkedin.com/in/juan
RESUMEN PROFESIONAL
Product Designer con 10+ años en fintech, edtech y delivery. Construí y goberné sistemas en Figma, con tokens y documentación.
EXPERIENCIA LABORAL
Semi Senior Product Designer
Ueno bank (ITTI S.A.E.C.A) | Paraguay (remoto) | 09/2026 – 11/2026
Entidad financiera paraguaya con una propuesta de banca digital. A través de su app ofrecía servicios como cuentas, tarjetas, transferencias y
productos de ahorro e inversión.
• Diseñé 12 componentes nuevos para la sección de rentabilidad y validé su impacto con A/B test (n = 8.400): la conversión a productos de
ahorro subió de 4,2% a 6,1% y el tiempo en tarea bajó 22%.
• Rediseñé las secciones de rentabilidad y cuentas, con una reducción del 35% en consultas a soporte sobre saldos.
Semi Senior Product Designer
Gopass | Colombia | 01/2024 – 07/2025
Superapp de movilidad de Colombia que permite pagar peajes, parqueaderos y otros servicios de forma digital y sin efectivo.
• Lideré el rediseño end-to-end del flujo de pagos para una base de cientos de miles de usuarios.
HABILIDADES
Diseño: Figma, Design systems
EDUCACIÓN
Ingeniería de Sistemas y Diseño Interactivo (Pregrado) — Universidad Jorge Tadeo Lozano, Bogotá | 2018 – 2022`

describe("leer un PDF no pierde información ni cambia la estructura", () => {
  it("un nombre en MAYÚSCULAS es el nombre; el cargo de abajo es el título y la línea con barras son los titulares", async () => {
    const r = await runCvPipeline(TEXT)
    expect(r.method).toBe("estructurado")
    expect(r.cv.header).toMatchObject({ fullName: "JUAN BUITRAGO", headline: "Semi Senior Product Designer", location: "Bogotá, CO" })
    expect(r.cv.header.taglines).toEqual(["AI-Assisted Design Workflows", "Design Systems", "Figma Passionate", "UX/UI", "Research", "Product Strategy"])
  })

  it("la descripción del puesto (aunque la hoja la parta en dos líneas) se guarda entera como descripción, no como cabecera ni como una viñeta falsa", async () => {
    const { cv } = await runCvPipeline(TEXT)
    const ueno = cv.experience[0]
    expect(ueno.description).toBe("Entidad financiera paraguaya con una propuesta de banca digital. A través de su app ofrecía servicios como cuentas, tarjetas, transferencias y productos de ahorro e inversión.")
    expect(ueno.bullets).toHaveLength(2)
    expect(ueno.bullets[0]).toMatch(/^Diseñé 12 componentes nuevos/)
    expect(ueno.bullets[0]).toContain("bajó 22%") // la viñeta partida se une
    expect(cv.experience[1].description).toMatch(/^Superapp de movilidad de Colombia/)
    expect(cv.experience[1].bullets).toHaveLength(1)
    expect(cv.experience[0]).toMatchObject({ company: "Ueno bank (ITTI S.A.E.C.A)", location: "Paraguay (remoto)", startDate: "09/2026", endDate: "11/2026" })
  })

  it("nada del texto original se pierde: cada línea de la experiencia está en la descripción o en las viñetas", async () => {
    const { cv } = await runCvPipeline(TEXT)
    const kept = cv.experience.flatMap((e) => [e.description ?? "", ...e.bullets]).join(" ").replace(/\s+/g, " ")
    for (const frag of ["Entidad financiera paraguaya", "productos de ahorro e inversión.", "ahorro subió de 4,2% a 6,1%", "una base de cientos de miles de usuarios"]) expect(kept).toContain(frag)
  })

  it("un nombre con mayúscula inicial sigue siendo el nombre, y un cargo no se toma por nombre", () => {
    expect(heuristicIdentity("Mario Quintero\nIngeniero de Software\nBogotá, Colombia").fullName).toBe("Mario Quintero")
    expect(heuristicIdentity("Semi Senior Product Designer\nMario Quintero\nBogotá, Colombia").fullName).toBe("Mario Quintero")
  })

  it("un CV sin viñetas (párrafos) sigue tomando sus frases como logros", () => {
    const blocks = splitExperienceBlocks("Analista | Itti | 2020 – 2022\nDefiní las métricas de éxito del producto con el equipo.\nLideré el rediseño de la plataforma de pagos.")
    expect(blocks[0].bullets.length).toBeGreaterThanOrEqual(1)
    expect(blocks[0].description).toBeUndefined()
  })
})

describe("la frase de disponibilidad que escribe la app se lee como disponibilidad", () => {
  const WITH = TEXT.replace("con tokens y documentación.", "con tokens y documentación.\nDisponibilidad inmediata y modalidad híbrida desde Bogotá, CO.")

  it("al volver a subir el CV, la última frase del resumen es la disponibilidad y sale del resumen", async () => {
    const { cv } = await runCvPipeline(WITH)
    expect(cv.availability).toMatchObject({ start: "immediate", modality: ["hybrid"], schedule: [], contract: [] })
    expect(cv.summary).toBe("Product Designer con 10+ años en fintech, edtech y delivery. Construí y goberné sistemas en Figma, con tokens y documentación.")
    expect(cv.summary).not.toMatch(/Disponibilidad/)
  })

  it("lee todo lo que la app puede escribir (español e inglés) y vuelve a escribir exactamente la misma frase", () => {
    const cases: CVAvailability[] = [
      { start: "immediate", modality: ["hybrid"], schedule: ["full_time"], contract: ["contractor"] },
      { start: "date", startDate: "09/2026", modality: ["remote", "hybrid"], schedule: ["full_time", "part_time"], contract: ["freelance", "contractor"], timezone: "UTC-5", relocation: true, travel: true },
      { modality: ["onsite"], schedule: [], contract: ["employee"] },
      { timezone: "UTC-5", modality: [], schedule: ["flexible"], contract: [] },
      { start: "one_month", modality: ["remote"], schedule: [], contract: ["internship"], workAuth: "Autorizado para trabajar en Colombia" },
    ]
    for (const a of cases) for (const lang of ["es", "en"] as const) {
      const [line] = availabilityLines(a, lang, (d) => d, "Bogotá, CO")
      const got = takeAvailability(`Resumen de prueba con dos frases. Otra frase.\n${line}`, "Bogotá, CO")
      expect(got.availability, `${lang} ${line}`).toBeDefined()
      expect(availabilityLines(got.availability, lang, (d) => d, "Bogotá, CO"), `${lang} ${line}`).toEqual([line])
      expect(got.rest).toBe("Resumen de prueba con dos frases. Otra frase.")
    }
  })

  it("el texto que escribió la persona NO se toca, aunque hable de disponibilidad", () => {
    for (const t of [
      "Diseñadora con 10 años de experiencia. Disponible para nuevos retos en producto.",
      "Disponibilidad inmediata para viajar y trabajar con equipos globales en proyectos de largo plazo.",
      "Product Designer con experiencia. Trabajo remoto desde Bogotá.",
    ]) expect(takeAvailability(t, "Bogotá, CO")).toEqual({ rest: t })
  })
})

