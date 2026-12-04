import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { DESIGN_PRESETS, FONT_META } from "@/lib/ats/design"

const MAX = 60

describe("content design: textos de ayuda cortos", () => {
  it("las opciones de diseño no pasan de 60 caracteres", () => {
    const src = readFileSync("components/settings/design-studio.tsx", "utf8")
    const hints = [...src.matchAll(/hint: "([^"]+)"/g)].map((m) => m[1])
    expect(hints.length).toBeGreaterThan(30)
    expect(hints.filter((h) => h.length > MAX)).toEqual([])
  })
  it("los presets y las fuentes tampoco", () => {
    expect(DESIGN_PRESETS.filter((p) => p.description.length > MAX).map((p) => p.id)).toEqual([])
    expect(Object.entries(FONT_META).filter(([, m]) => m.note.length > MAX).map(([f]) => f)).toEqual([])
  })
})
