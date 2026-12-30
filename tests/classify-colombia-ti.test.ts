import { describe, expect, it } from "vitest"
import { classifyRole } from "@/lib/jobs/classify"

// 30-dic-2026: títulos colombianos de TI que el clasificador descartaba como «no tecnología» (ver docs/DIAGNOSTICO-INGESTA-2026-12-30.md).
describe("títulos colombianos de TI", () => {
  it.each([
    ["practicante profesional de ingenieria de sistemas", "infraestructura"],
    ["aprendiz ingeniero en sistema", "infraestructura"],
    ["coordinador de ti", "gestion-ti"],
    ["lider de tecnologia", "gestion-ti"],
    ["gestor de accesos ti", "seguridad"],
    ["analista de tecnologia bogota", "consultoria-ti"],
    ["analista de tecnologias de la operacion id 9773", "consultoria-ti"],
    ["supervisor de operaciones data center", "infraestructura"],
    ["asistente profesional de informatica ingenieroa de sistemas", "soporte-ti"],
    ["auxiliar de sistemas", "soporte-ti"],
    ["practicante profesional enfoque en big data y machine learning", "datos"],
  ])("«%s» es de tecnología (%s)", (title, family) => {
    const c = classifyRole({ title })
    expect(c.tech).toBe(true)
    expect(c.family).toBe(family)
  })
})

// Los falsos amigos que NO deben pasar a ser tecnología con esas reglas.
describe("falsos amigos que siguen fuera", () => {
  it.each([
    "tecnologo sst",
    "tecnologa quimica mujer que resida en el norte de medellin",
    "analista de tecnologia de alimentos",
    "coordinador de tecnologia de alimentos",
    "asistente de sistemas de gestion integrado",
    "auxiliar del sistema integrado de gestion para apartado",
    "asesor a comercial de tecnologia",
    "promotor a de tecnologia celulares",
    "asesor comercial telecomunicaciones",
    "analista de marketing digital bogota",
    "asistente de datos maestros",
    "auxiliar administrativo manejo base de datos",
    "analista de sistemas integrados de gestion para guarne",
    "docente de ingenieria de sistemas",
    "ingeniero electricista sistemas fotovoltaicos",
  ])("«%s» no es de tecnología", (title) => {
    expect(classifyRole({ title }).tech).toBe(false)
  })
})
