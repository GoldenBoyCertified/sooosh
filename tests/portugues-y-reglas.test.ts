import { describe, expect, it } from "vitest"
import { isHeadingLine, isIntroLine } from "@/lib/ai/parse-offer-lines"
import { enrichByRules } from "@/lib/enrich/rules"
import { looksPortuguese } from "@/lib/jobs/portuguese"
import { offerSchema, type Offer } from "@/lib/schemas/offer"
import { splitSections } from "@/lib/sources/sections"

describe("ofertas en portugués (decisión de Juan: no se importan)", () => {
  it("reconoce una oferta en portugués por sus letras y palabras", () => {
    const pt = "Analista de Operações\nBuscamos pessoas com experiência em gestão. Você vai trabalhar na nossa equipe de atendimento. Conhecimento em Excel é desejável. Formação em administração e ação comercial. Não é necessário experiência."
    expect(looksPortuguese(pt)).toBe(true)
  })
  it("no toca el inglés que solo nombra lugares con ã/õ (São Paulo, João)", () => {
    expect(looksPortuguese("Account Executive, Enterprise (São Paulo, Brazil)\nJoin our São Paulo office in São Paulo. Contact João and São Luís team. Experience required.")).toBe(false)
    expect(looksPortuguese("Customer Support Specialist (Spanish Speaker)\nHybrid in São Paulo")).toBe(false)
  })
  it("no toca el español (tiene ñ, o no tiene ã/õ)", () => {
    expect(looksPortuguese("Analista de operaciones\nBuscamos personas con experiencia en gestión. Conocimiento de Excel. Formación en administración. Años de experiencia. Mañana y tarde.")).toBe(false)
  })
  it("pide las DOS señales: letras y palabras típicas", () => {
    expect(looksPortuguese("ã ã õ õ ã")).toBe(false)
    expect(looksPortuguese("vaga não você nosso")).toBe(false)
  })
})

describe("títulos y presentaciones que la IA marca como requisito", () => {
  it.each(["What You Will Be Doing", "THE CHALLENGE", "Qualifications", "About the role", "Experience:", "*Programación de Mantenciones:", "Sueldo Ofrecido:", "Requisitos", "What you'll bring", "YOUR IMPACT"])(
    "título: %s",
    (l) => expect(isHeadingLine(l)).toBe(true),
  )
  it.each([
    "SQL",
    "PYTHON",
    "Experience directly managing recruiters",
    "Perfil comercial con 3 años",
    "5+ years of professional software engineering experience",
    "Bachelor's degree in Computer Science",
    "Develop and own the frontend experience",
    "The team works with Kafka and Postgres",
    "Experiencia de 3 a 5 años en QA",
  ])("NO es título: %s", (l) => expect(isHeadingLine(l)).toBe(false))
  it("presentación de empresa sí; «At least 5 years» no", () => {
    expect(isIntroLine("At Alan, every decision we make about our members' care")).toBe(true)
    expect(isIntroLine("Our health services in Belgium is where you can make a difference")).toBe(true)
    expect(isIntroLine("We are a fast-growing fintech")).toBe(true)
    expect(isIntroLine("At least 5 years of experience with Python")).toBe(false)
    expect(isIntroLine("Our stack includes Python")).toBe(false)
  })
})

describe("separador de requisitos por reglas (viñetas «-» y títulos variados)", () => {
  const lines = [
    "Importante empresa busca Ejecutivo/a comercial.",
    "Funciones Principales:",
    "- Atención presencial de clientes",
    "- Venta de servicios Hogar y Móvil",
    "Ofrecemos:",
    "- Sueldo base de $553.553 + gratificación",
    "- Comisión sin tope",
    "Jornada:",
    "- Lunes a Jueves de 09:30 a 18:30 hrs",
    "Requisitos excluyentes:",
    "- Experiencia mínima de 1 año en ventas",
    "- Disponibilidad inmediata",
  ]
  it("reconoce viñetas con «-» y NO cuela beneficios ni horarios como requisitos", () => {
    const s = splitSections(lines)
    expect(s.responsibilities).toEqual(["Atención presencial de clientes", "Venta de servicios Hogar y Móvil"])
    expect(s.requirements).toEqual(["Experiencia mínima de 1 año en ventas", "Disponibilidad inmediata"])
    expect([...s.requirements, ...s.responsibilities].join(" ")).not.toMatch(/Sueldo|Comisión|Lunes/)
  })
  it("«Principales responsabilidades», «¿Cuáles serán tus funciones?» y «Requisitos deseables»", () => {
    const s = splitSections(["Principales responsabilidades", "- Generar informes", "- Coordinar reuniones", "¿Cuáles serán tus funciones?", "* Atender clientes", "Requisitos deseables", "• Inglés", "• SQL"])
    expect(s.responsibilities).toEqual(["Generar informes", "Coordinar reuniones", "Atender clientes"])
    expect(s.niceToHave).toEqual(["Inglés", "SQL"])
  })
  it("viñetas numeradas y con guion largo", () => {
    expect(splitSections(["Requisitos", "1. Título profesional", "2) Dos años de experiencia", "– Inglés intermedio"]).requirements).toHaveLength(3)
  })
  it("un texto sin títulos ni viñetas no inventa nada", () => {
    expect(splitSections(["Buscamos a alguien con ganas de aprender y crecer en un equipo joven."])).toEqual({ requirements: [], responsibilities: [], niceToHave: [] })
  })
})

describe("estructurar por reglas, sin modelo", () => {
  const pobre = (): Offer => offerSchema.parse({ title: "Ejecutivo comercial", company: "Acme", language: "es", requirements: [], responsibilities: [], niceToHave: [] })
  const texto = ["Importante empresa busca ejecutivo comercial para sucursal con atención presencial y metas mensuales.", ...["Funciones Principales:", "- Atención presencial de clientes", "- Venta de servicios", "Ofrecemos:", "- Comisión sin tope", "Requisitos:", "- Experiencia mínima de 2 años en ventas", "- Disponibilidad inmediata"], "Si cumples con el perfil, te invitamos a postular con nosotros y crecer con la empresa."].join("\n")

  it("deja la oferta «rica» con líneas literales y años de experiencia, sin beneficios", () => {
    const r = enrichByRules(pobre(), texto)!
    expect(r.offer.responsibilities).toEqual(["Atención presencial de clientes", "Venta de servicios"])
    expect(r.offer.requirements).toEqual(["Experiencia mínima de 2 años en ventas", "Disponibilidad inmediata"])
    expect(r.offer.yearsExperience).toMatchObject({ min: 2 })
    for (const l of [...r.offer.requirements, ...r.offer.responsibilities]) expect(texto).toContain(l) // anti-invención
  })
  it("no pisa lo que la oferta ya tenía", () => {
    const o = offerSchema.parse({ title: "X", language: "es", requirements: ["Ya estaba"], responsibilities: [], niceToHave: [] })
    expect(enrichByRules(o, texto)!.offer.requirements).toEqual(["Ya estaba"])
  })
  it("texto corto o sin estructura: null (queda para la IA)", () => {
    expect(enrichByRules(pobre(), "Buscamos gente.")).toBeNull()
    expect(enrichByRules(pobre(), "Texto corrido sin ninguna estructura. ".repeat(12))).toBeNull()
  })
})
