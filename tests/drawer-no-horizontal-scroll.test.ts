import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/** Regla de Juan (29-dic-2026): en un drawer NUNCA hay scroll horizontal. Toda zona con scroll vertical dentro de un drawer lleva también `overflow-x-hidden`. */
const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : f.endsWith(".tsx") ? [join(d, f)] : []))

describe("drawers sin scroll horizontal", () => {
  const files = [...walk("components"), ...walk("app")].filter((f) => !f.includes("components/ui/") && readFileSync(f, "utf8").includes("DrawerContent"))
  for (const f of files) {
    it(f, () => {
      const lines = readFileSync(f, "utf8").split("\n").filter((l) => l.includes("overflow-y-auto"))
      for (const l of lines) expect(l, `${f}: «${l.trim().slice(0, 80)}»`).toContain("overflow-x-hidden")
    })
  }
})
