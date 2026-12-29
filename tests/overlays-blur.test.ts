import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

/** Todo fondo que cubre la pantalla detrás de un panel (drawer, sheet, diálogo) lleva desenfoque (Juan, 29-dic-2026: «algunos drawers salían sin blur»): se arregla en el componente base, no en cada uso. */
describe("overlays con blur", () => {
  for (const f of ["drawer", "dialog", "sheet", "alert-dialog"]) {
    it(`components/ui/${f}.tsx`, () => expect(readFileSync(`components/ui/${f}.tsx`, "utf8")).toContain("backdrop-blur"))
  }
})
