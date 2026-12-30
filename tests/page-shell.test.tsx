import { renderToStaticMarkup } from "react-dom/server"
import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { PAGE_WIDTH, PageShell } from "@/components/common/page-shell"

const read = (f: string) => readFileSync(path.join(__dirname, "..", f), "utf8")

describe("PageShell: la barra superior y el contenido salen del mismo ancho, por construcción", () => {
  it("desde el 30-dic-2026 (Juan) el contenido usa TODO el ancho: los tres nombres valen max-w-none", () => {
    expect(PAGE_WIDTH).toEqual({ narrow: "max-w-none", medium: "max-w-none", wide: "max-w-none" })
  })
  it.each(["narrow", "medium", "wide"] as const)("%s: la barra y el contenido llevan la MISMA clase de ancho y el mismo relleno lateral", (w) => {
    const html = renderToStaticMarkup(
      <PageShell width={w} title="Título" back={{ href: "/" }}>
        <p>contenido</p>
      </PageShell>,
    )
    const bar = html.slice(html.indexOf("<header"), html.indexOf("<h1"))
    const main = html.slice(html.indexOf("<main"))
    expect(bar).toContain(PAGE_WIDTH[w])
    expect(main).toContain(PAGE_WIDTH[w])
    expect(bar).toContain("px-4")
    expect(bar).toContain("sm:px-6")
    expect(main.slice(0, main.indexOf(">"))).toContain("px-4")
    expect(main.slice(0, main.indexOf(">"))).toContain("sm:px-6")
  })
  it("el ancho es el del CONTENIDO: ningún elemento junta la clase de ancho con relleno lateral (si no, el contenido mide menos de lo que dice el nombre)", () => {
    for (const w of Object.keys(PAGE_WIDTH) as (keyof typeof PAGE_WIDTH)[]) {
      const html = renderToStaticMarkup(<PageShell width={w} title="T" back={{ href: "/" }}>x</PageShell>)
      const classes = [...html.matchAll(/class="([^"]*)"/g)].map((m) => m[1]).filter((c) => c.includes(PAGE_WIDTH[w]))
      expect(classes.length).toBeGreaterThanOrEqual(2) // barra y contenido
      for (const c of classes) expect(c).not.toMatch(/(^|\s)(sm:)?p[xlr]-/)
    }
  })
  it("el botón de volver es un enlace (href) o un botón (onClick), con su etiqueta, y su ícono queda en el borde del contenido (-ml-2.5)", () => {
    const link = renderToStaticMarkup(<PageShell width="medium" title="X" back={{ href: "/notificaciones", label: "Volver a mis alertas" }}>x</PageShell>)
    expect(link).toMatch(/<a [^>]*href="\/notificaciones"[^>]*aria-label="Volver a mis alertas"|<a [^>]*aria-label="Volver a mis alertas"[^>]*href="\/notificaciones"/)
    expect(link).toContain("-ml-2.5")
    const btn = renderToStaticMarkup(<PageShell width="narrow" title="X" back={{ onClick: () => {} }}>x</PageShell>)
    expect(btn).toMatch(/<button[^>]*aria-label="Volver"/)
    expect(btn).toContain("-ml-2.5")
  })
  it("las 4 pantallas con barra de volver usan PageShell y ya no repiten el ancho a mano", () => {
    const uses: Record<string, string> = { "app/ajustes/page.tsx": "wide", "app/notificaciones/page.tsx": "medium", "app/alertas/[id]/page.tsx": "medium", "components/ats/ats-screen.tsx": "narrow" }
    for (const [f, w] of Object.entries(uses)) {
      const s = read(f)
      expect(s, f).toContain(`<PageShell width="${w}"`)
      expect(s, f).not.toContain("<StickyHeader")
      expect(s, f).not.toMatch(/max-w-(2xl|4xl)\b/)
    }
  })
})
