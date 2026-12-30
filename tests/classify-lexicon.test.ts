import { describe, expect, it } from "vitest"
import { classifyRole } from "@/lib/jobs/classify"

// Alcance (Juan, 30-dic-2026): tecnología, datos, diseño de TODO tipo e ingeniería cercana a tecnología. Cada fila es un título real o una variante frecuente entre plataformas.
const IN: [string, string][] = [
  // diseño de todo tipo
  ["Diseñador Industrial", "diseno-industrial"],
  ["Industrial Designer", "diseno-industrial"],
  ["Diseñador de empaques y envases", "diseno-industrial"],
  ["Mechanical Design Engineer", "diseno-industrial"],
  ["Diseñador de Interiores", "diseno-espacios"],
  ["Interior Designer", "diseno-espacios"],
  ["Diseñador de espacios comerciales", "diseno-espacios"],
  ["Diseñadora Paisajista", "diseno-espacios"],
  ["Diseñador de Modas", "diseno-moda"],
  ["Fashion Designer", "diseno-moda"],
  ["Diseñador textil", "diseno-moda"],
  ["Patronista", "diseno-moda"],
  ["Diseñador Gráfico", "diseno-digital"],
  ["Graphic Designer", "diseno-digital"],
  ["Diseñador UX/UI", "diseno-digital"],
  ["Diseñador web", "diseno-digital"],
  ["Web Designer", "diseno-digital"],
  ["Product Designer", "diseno-digital"],
  ["UX Researcher", "diseno-digital"],
  ["Diseñador de producto digital", "diseno-digital"],
  ["Motion Designer", "diseno-digital"],
  // ingeniería cercana a tecnología
  ["Ingeniero Electrónico", "ingenieria-electronica"],
  ["Ingeniero Electricista", "ingenieria-electronica"],
  ["Ingeniera Eléctrica de proyectos", "ingenieria-electronica"],
  ["Ingeniero de Automatización y Control", "ingenieria-electronica"],
  ["Ingeniero Mecatrónico", "ingenieria-electronica"],
  ["Electrical Engineer", "ingenieria-electronica"],
  ["Automation Engineer", "ingenieria-electronica"],
  ["Especialista en instrumentación", "ingenieria-electronica"],
  // IA y datos: nombres distintos para el mismo rol
  ["AI Engineer", "datos"],
  ["Ingeniero de IA", "datos"],
  ["Ingeniero en inteligencia artificial", "datos"],
  ["Machine Learning Engineer", "datos"],
  ["Ingeniero de Machine Learning", "datos"],
  ["MLOps Engineer", "datos"],
  ["Data Scientist", "datos"],
  ["Científico de Datos", "datos"],
  ["Analista de Business Intelligence", "datos"],
  ["LLM Engineer", "datos"],
  // producto
  ["Product Manager", "producto"],
  ["Gerente de Producto", "producto"],
  ["Product Owner", "producto"],
  ["Analista de producto digital", "producto"],
]
describe("el alcance y las variantes de nombre de un mismo rol", () => {
  it.each(IN)("«%s» entra como %s", (title, family) => {
    const c = classifyRole({ title })
    expect(c.family).toBe(family)
    expect(c.tech).toBe(true)
  })
})

// Lo que NO entra: otras ingenierías, y títulos con palabras parecidas.
describe("lo que sigue fuera", () => {
  it.each([
    "Ingeniero Comercial",
    "Ingeniero Civil residente de obra",
    "Ingeniero Minero",
    "Ingeniero agrónomo comercial casanare",
    "Ingeniero SST control operacional",
    "Ingeniero de control de calidad",
    "Ingeniero Químico de planta",
    "Técnico electricista",
    "Diseñador instruccional",
    "Diseño organizacional analista",
    "Travel Design Specialist",
    "Asesor exp en diseño de interiores marmolero cocinero",
    "Especialista automatización de procesos de marketing",
  ])("«%s» no entra", (title) => {
    expect(classifyRole({ title }).tech).toBe(false)
  })
})
