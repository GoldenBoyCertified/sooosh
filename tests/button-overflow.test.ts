import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

describe("regla «nada se desborda» (1-dic-2026)", () => {
  const src = readFileSync("components/ui/button.tsx", "utf8")
  it("el botón nunca es más ancho que su contenedor y su texto largo se parte", () => {
    const base = src.slice(src.indexOf("cva("), src.indexOf("variants:"))
    expect(base).toContain("max-w-full")
    expect(base).not.toContain("whitespace-nowrap")
  })
  it("las alturas de texto son mínimas (min-h), no fijas: un botón de dos líneas crece", () => {
    const sizes = src.slice(src.indexOf("size: {"), src.indexOf("icon:"))
    expect(sizes).not.toMatch(/"h-\d/)
    expect(sizes).toContain("min-h-9")
  })
})
