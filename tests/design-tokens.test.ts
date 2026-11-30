import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { EFFECT_COLORS, TOKENS, token } from "@/lib/design-tokens"

describe("tokens de diseño", () => {
  const doc = readFileSync("docs/DESIGN-TOKENS.md", "utf8")
  it("cada token de código está documentado con sus mismas clases", () => {
    for (const [name, classes] of Object.entries(TOKENS)) {
      expect(doc, `token ${name} sin documentar`).toContain(`\`${name}\``)
      expect(doc, `clases de ${name} desactualizadas en docs/DESIGN-TOKENS.md`).toContain(`\`${classes}\``)
    }
  })
  it("sin valores arbitrarios de Tailwind (corchetes) en ningún token", () => {
    for (const classes of Object.values(TOKENS)) expect(classes).not.toMatch(/\[|\]/)
  })
  it("el título de portada es más pequeño y más cerrado que antes, y la pila más junta", () => {
    expect(token("hero-title")).toContain("tracking-tighter")
    expect(token("hero-title")).toContain("text-2xl")
    expect(token("hero-subtitle")).toContain("text-sm")
    expect(token("hero-stack")).toContain("gap-1.5")
  })
  it("la prueba `display-title` es más grande, más gruesa y menos cerrada que `hero-title`", () => {
    const hero = token("hero-title")
    const display = token("display-title")
    expect(display).toContain("text-3xl")
    expect(display).toContain("sm:text-4xl")
    expect(display).toContain("font-semibold")
    expect(display).toContain("tracking-tight")
    expect(display).not.toContain("tracking-tighter") // menos cerrado: −0,025 em en vez de −0,05 em
    expect(hero).toContain("font-medium") // el de la portada no cambia hasta que Juan apruebe la prueba
  })
  it("los colores de efectos están documentados con su valor", () => {
    for (const [name, value] of Object.entries(EFFECT_COLORS)) {
      expect(doc, `color ${name} sin documentar`).toContain(`\`${name}\``)
      expect(doc, `valor de ${name} desactualizado`).toContain(`\`${value}\``)
    }
  })
})
