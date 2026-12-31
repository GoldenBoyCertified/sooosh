import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { OVERLAY_BLUR } from "@/lib/layout"

/**
 * El velo de los paneles (Drawer, Dialog, Sheet, AlertDialog) SIEMPRE desenfoca lo de atrás (Juan, 31-dic-2026: «se daña constantemente»).
 * Esta prueba falla si alguien le quita el desenfoque a un velo, lo reemplaza por una clase suelta o monta un panel sin velo.
 */
const ROOT = path.join(__dirname, "..")
const read = (f: string) => readFileSync(path.join(ROOT, f), "utf8")
const OVERLAYS: [file: string, fn: string][] = [
  ["components/ui/drawer.tsx", "DrawerOverlay"],
  ["components/ui/dialog.tsx", "DialogOverlay"],
  ["components/ui/sheet.tsx", "SheetOverlay"],
  ["components/ui/alert-dialog.tsx", "AlertDialogOverlay"],
]

describe("velo con desenfoque detrás de los paneles", () => {
  it("la constante oscurece y desenfoca", () => {
    expect(OVERLAY_BLUR).toMatch(/backdrop-blur-(sm|md|lg|xl)/)
    expect(OVERLAY_BLUR).toContain("bg-black/")
  })
  for (const [file, fn] of OVERLAYS) {
    it(`${fn} usa la constante única (y no una clase suelta)`, () => {
      const src = read(file)
      const start = src.indexOf(`function ${fn}`)
      expect(start).toBeGreaterThan(-1)
      const body = src.slice(start, src.indexOf("\n}\n", start))
      expect(body).toContain("OVERLAY_BLUR")
      expect(body).not.toMatch(/backdrop-blur/) // el desenfoque vive solo en la constante
      expect(body).not.toMatch(/bg-black/)
    })
  }
  it("el Drawer monta su velo siempre que es modal (no se esconde tras otra condición)", () => {
    const src = read("components/ui/drawer.tsx")
    expect(src).toMatch(/modal === true &&\s*\(\s*<DrawerOverlay/)
  })
  it("ningún panel de la app pasa modal distinto de verdadero (sin velo no hay desenfoque)", () => {
    const files = ["components/offers/offer-adapt.tsx", "components/layout/more-sheet.tsx", "components/jobs/offer-drawer.tsx", "components/jobs/search-filters-sheet.tsx", "components/jobs/responsive-sheet.tsx", "components/jobs/search-profile-panel.tsx", "components/jobs/apply-email-settings-drawer.tsx", "components/jobs/week-card.tsx", "components/jobs/apply-email-panel.tsx"]
    for (const f of files) expect(read(f), f).not.toMatch(/modal=\{?["']?(false|trap-focus)/)
  })
})
