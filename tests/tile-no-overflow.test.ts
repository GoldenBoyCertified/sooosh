import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

/** Un dato largo en una insignia (p. ej. una lista de países) no puede ensanchar la tarjeta ni la página (Juan, 29-dic-2026: «nada se desborda jamás»). */
it("las insignias de la tarjeta se recortan en vez de desbordar", () => {
  const s = readFileSync("components/tile.tsx", "utf8")
  const badges = s.match(/<Badge[^>]*key=\{t\}[^>]*>/g) ?? []
  expect(badges.length).toBe(2)
  for (const b of badges) expect(b).toContain("max-w-full")
  expect(s.match(/<span className="truncate">\{t\}<\/span>/g)?.length).toBe(2)
})
