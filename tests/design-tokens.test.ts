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
  it("hay UN solo título grande, `display-title` (30/36 px, peso 600, −0,025 em), y ya no existe `hero-title`", () => {
    const display = token("display-title")
    expect(display).toContain("text-3xl")
    expect(display).toContain("sm:text-4xl")
    expect(display).toContain("font-semibold")
    expect(display).toContain("tracking-tight")
    expect(display).not.toContain("tracking-tighter")
    expect(Object.keys(TOKENS)).not.toContain("hero-title")
    expect(token("hero-subtitle")).toContain("text-sm")
    expect(token("hero-stack")).toContain("gap-1.5")
  })
  it("todo título grande de la app usa `display-title`: ningún título usa tamaños propios sobre text-xl", () => {
    const files = ["components/jobs/job-search.tsx", "components/ats/ats-context.tsx"]
    for (const f of files) expect(readFileSync(f, "utf8"), f).toContain('token("display-title")')
    expect(readFileSync("components/jobs/job-search.tsx", "utf8")).not.toContain("hero-title")
  })
  it("los colores de efectos están documentados con su valor", () => {
    for (const [name, value] of Object.entries(EFFECT_COLORS)) {
      expect(doc, `color ${name} sin documentar`).toContain(`\`${name}\``)
      expect(doc, `valor de ${name} desactualizado`).toContain(`\`${value}\``)
    }
  })
})
