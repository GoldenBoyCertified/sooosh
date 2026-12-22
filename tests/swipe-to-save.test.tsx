import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { SWIPE_COMMIT, SwipeToSave } from "@/components/motion/swipe-to-save"

describe("deslizar para guardar", () => {
  it("sin dedo (servidor y ratón) solo se ve la tarjeta, sin la capa de acción", () => {
    const html = renderToStaticMarkup(<SwipeToSave saved={false} onToggle={() => {}}><a href="/x">Oferta</a></SwipeToSave>)
    expect(html).toBe('<a href="/x">Oferta</a>')
  })
  it("solo hacia la izquierda (el borde izquierdo es el gesto «volver» de iOS) y con umbral claro", () => {
    const src = readFileSync("components/motion/swipe-to-save.tsx", "utf8")
    expect(src).toContain("right: 0")
    expect(src).toContain('touchAction: "pan-y"')
    expect(SWIPE_COMMIT).toBeGreaterThanOrEqual(64)
  })
})
