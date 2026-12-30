import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { classifyRole } from "@/lib/jobs/classify"

/**
 * Conjunto de verdad de títulos (Juan, 30-dic-2026, fase 2 del plan «no perder ofertas»): cargos REALES leídos de Magneto, Chiletrabajos, Luk, Trabajando y Wompi (Buk),
 * etiquetados a mano. `f` = la familia esperada; `null` = fuera del sector. Si una regla nueva rompe uno, la prueba falla; cada caso que se encuentre perdido se AGREGA aquí.
 */
const gold: { t: string; f: string | null }[] = JSON.parse(readFileSync("tests/fixtures/gold-titles.json", "utf8"))

describe("conjunto de verdad de cargos", () => {
  it("tiene casos de las dos clases", () => {
    expect(gold.filter((g) => g.f).length).toBeGreaterThan(100)
    expect(gold.filter((g) => !g.f).length).toBeGreaterThan(50)
  })
  const errors = gold.flatMap((g) => {
    const c = classifyRole({ title: g.t })
    return g.f ? (c.family === g.f ? [] : [`DEBÍA SER ${g.f} → ${c.family}: ${g.t}`]) : c.tech ? [`DEBÍA QUEDAR FUERA → ${c.family}: ${g.t}`] : []
  })
  it("el clasificador acierta en cada cargo etiquetado", () => {
    expect(errors, errors.join("\n")).toEqual([])
  })
})

describe("cargos ambiguos: decide lo que la oferta pide", () => {
  const c = (title: string, skills: string[]) => classifyRole({ title, skills })
  it("con varias habilidades técnicas de una familia, es de esa familia", () => {
    expect(c("Analista Senior", ["SQL", "Python", "Power BI"]).family).toBe("datos")
    expect(c("Especialista", ["React", "TypeScript"]).family).toBe("desarrollo")
    expect(c("Consultor Líder", ["AWS", "Docker", "Terraform"]).family).toBe("infraestructura")
  })
  it("con una o dos habilidades de ofimática o datos, no se abre", () => {
    expect(c("Analista Senior", ["Excel", "SQL"]).tech).toBe(false)
    expect(c("Analista", ["SQL", "Python"]).tech).toBe(false)
    expect(c("Analista", []).tech).toBe(false)
  })
  it("no cambia lo que el título ya dice ni las otras ingenierías", () => {
    expect(c("Analista contable", ["SQL", "Python", "Power BI"]).tech).toBe(false)
    expect(c("Ingeniero civil", ["Python", "SQL", "Power BI"]).tech).toBe(false)
  })
})
