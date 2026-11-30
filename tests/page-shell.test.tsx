import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { PAGE_WIDTH, PageShell } from "@/components/common/page-shell"

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")

describe("PageShell: la barra superior y el contenido salen del mismo ancho, por construcción", () => {
  it("hay solo tres anchos con nombre: narrow (416), medium (672) y wide (896)", () => {
    expect(PAGE_WIDTH).toEqual({ narrow: "max-w-104", medium: "max-w-2xl", wide: "max-w-4xl" })
  })
  it.each(["narrow", "medium", "wide"] as const)("%s: la barra y el contenido llevan la MISMA clase de ancho", (w) => {
    const html = renderToStaticMarkup(
      <PageShell width={w} title="Título" back={{ href: "/" }}>
        <p>contenido</p>
      </PageShell>,
    )
    const bar = html.slice(html.indexOf("<header"), html.indexOf("<h1"))
    const main = html.match(/<main[^>]*>/)![0]
    expect(bar).toContain(PAGE_WIDTH[w])
    expect(main).toContain(PAGE_WIDTH[w])
    for (const other of Object.values(PAGE_WIDTH).filter((x) => x !== PAGE_WIDTH[w])) {
      expect(bar).not.toContain(other)
      expect(main).not.toContain(other)
    }
    // mismo relleno lateral en los dos
    expect(bar).toContain("px-4")
    expect(bar).toContain("sm:px-6")
    expect(main).toContain("px-4")
    expect(main).toContain("sm:px-6")
  })
  it("el botón de volver es un enlace (href) o un botón (onClick), con su etiqueta, y su ícono queda en el borde del contenido (-ml-2.5)", () => {
    const link = renderToStaticMarkup(<PageShell width="medium" title="X" back={{ href: "/notificaciones", label: "Volver a mis alertas" }}>x</PageShell>)
    expect(link).toMatch(/<a [^>]*href="\/notificaciones"[^>]*aria-label="Volver a mis alertas"|<a [^>]*aria-label="Volver a mis alertas"[^>]*href="\/notificaciones"/)
    expect(link).toContain("-ml-2.5")
    const btn = renderToStaticMarkup(<PageShell width="narrow" title="X" back={{ onClick: () => {} }}>x</PageShell>)
    expect(btn).toMatch(/<button[^>]*aria-label="Volver"/)
    expect(btn).toContain("-ml-2.5")
  })
  it("las 5 pantallas con barra de volver usan PageShell y ya no repiten el ancho a mano", () => {
    const uses: Record<string, string> = { "app/ajustes/page.tsx": "wide", "app/notificaciones/page.tsx": "medium", "app/alertas/[id]/page.tsx": "medium", "app/mis-ofertas/page.tsx": "medium", "components/steps/step-profile.tsx": "narrow" }
    for (const [f, w] of Object.entries(uses)) {
      const s = read(f)
      expect(s, f).toContain(`<PageShell width="${w}"`)
      expect(s, f).not.toContain("<StickyHeader")
      expect(s, f).not.toMatch(/max-w-(2xl|4xl)\b/)
    }
  })
})
