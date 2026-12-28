import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { SuperSearch } from "@/components/jobs/super-search"

describe("SuperSearch (móvil)", () => {
  it("campo sin borde, con los tres puntos al extremo y su nombre accesible", () => {
    const html = renderToStaticMarkup(<SuperSearch id="b" label="Buscar ofertas" placeholder="Cargo" value="" onChange={() => {}} onMore={() => {}} />)
    expect(html).toContain("border-0")
    expect(html).toContain('aria-label="Más opciones"')
    expect(html).toContain('type="search"')
  })
  it("avisa en el nombre del botón cuántos filtros hay activos", () => {
    const html = renderToStaticMarkup(<SuperSearch id="b" label="Buscar" placeholder="Cargo" value="" onChange={() => {}} onMore={() => {}} moreBadge={2} />)
    expect(html).toContain("2 filtros activos")
  })
})
