import { describe, expect, it } from "vitest"
import { COMMANDS, needsReload } from "@/lib/palette/commands"

describe("paleta de órdenes", () => {
  it("cada orden tiene id único, texto en español y un destino interno", () => {
    expect(new Set(COMMANDS.map((c) => c.id)).size).toBe(COMMANDS.length)
    for (const c of COMMANDS) {
      expect(c.label.length).toBeGreaterThan(2)
      expect(c.href.startsWith("/")).toBe(true)
    }
  })
  it("las pestañas de /ofertas desde /ofertas recargan; lo demás navega", () => {
    expect(needsReload("/ofertas?tab=guardados", "/ofertas")).toBe(true)
    expect(needsReload("/ofertas?tab=guardados", "/cv")).toBe(false)
    expect(needsReload("/ajustes", "/ofertas")).toBe(false)
  })
})
