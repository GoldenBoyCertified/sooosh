import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { SearchBar } from "@/components/jobs/search-bar"
import { CONSENT_CLEARANCE, FLOATING_CLEARANCE } from "@/lib/layout"

describe("SearchBar (docs/DESIGN-SYSTEM.md §2)", () => {
  it("el campo y el botón de filtros miden lo mismo (44 px) y el botón cuenta los filtros activos", () => {
    const html = renderToStaticMarkup(<SearchBar id="b" label="Buscar" placeholder="Cargo" value="" onChange={() => {}} filters={{ active: 2, onOpen: () => {} }} />)
    expect(html).toContain("h-11")
    expect(html).toContain("size-11")
    expect(html).toContain("Filtros (2 activos)")
    expect(html).not.toContain("h-13")
  })
  it("sin filtros no hay botón; las medidas de aire salen de lib/layout", () => {
    expect(renderToStaticMarkup(<SearchBar id="b" label="Buscar" placeholder="Cargo" value="" onChange={() => {}} />)).not.toContain("Filtros")
    expect([FLOATING_CLEARANCE, CONSENT_CLEARANCE]).toEqual(["pb-24", "pb-72"])
  })
})
