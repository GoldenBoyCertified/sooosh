import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { Button } from "@/components/ui/button"

describe("regla «nada se desborda» y «el texto de un botón va en una línea» (1-dic-2026)", () => {
  const src = readFileSync("components/ui/button.tsx", "utf8")
  it("el botón nunca es más ancho que su contenedor y su texto no se parte", () => {
    const base = src.slice(src.indexOf("cva("), src.indexOf("variants:"))
    expect(base).toContain("max-w-full")
    expect(base).toContain("min-w-0")
    expect(base).toContain("whitespace-nowrap")
  })
  it("el texto del botón se recorta con «…» en vez de partirse: va envuelto en un span `truncate`", () => {
    const html = renderToStaticMarkup(<Button>Generar CV ATS para {"Plataformas de Gestión Documental"}</Button>)
    expect(html).toContain('class="min-w-0 truncate"')
    expect(html).toContain("Generar CV ATS para Plataformas de Gestión Documental")
  })
})
