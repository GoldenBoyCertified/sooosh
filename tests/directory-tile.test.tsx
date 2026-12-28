import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { DirectoryTile } from "@/components/sources/directory-tile"
import { linkedinJobsUrl } from "@/lib/sources/directory-shared"

describe("directorio de empresas", () => {
  it("con página de empleo, la tarjeta entera la abre en otra pestaña", () => {
    const html = renderToStaticMarkup(<DirectoryTile e={{ id: "1", name: "Bancolombia", country: "CO", careersUrl: "https://www.bancolombia.com/trabaja" }} bell={false} onBell={() => {}} />)
    expect(html).toContain('href="https://www.bancolombia.com/trabaja"')
    expect(html).toContain('target="_blank"')
    expect(html).toContain("noopener")
    expect(html).toContain("Ver ofertas")
  })
  it("sin página de empleo, lleva a sus ofertas en LinkedIn", () => {
    const html = renderToStaticMarkup(<DirectoryTile e={{ id: "2", name: "Nequi & Co", country: null, careersUrl: null }} bell onBell={() => {}} />)
    expect(html).toContain("linkedin.com/jobs/search/?keywords=Nequi%20%26%20Co")
    expect(html).toContain("Buscar en LinkedIn")
  })
  it("la campana avisa cuando la empresa abra tablero y se puede quitar", () => {
    const e = { id: "3", name: "Banco Ejemplo", country: "CO", careersUrl: null }
    const off = renderToStaticMarkup(<DirectoryTile e={e} bell={false} onBell={() => {}} />)
    expect(off).toContain('aria-pressed="false"')
    expect(off).toContain("Avisarme cuando Banco Ejemplo publique ofertas")
    const on = renderToStaticMarkup(<DirectoryTile e={e} bell onBell={() => {}} />)
    expect(on).toContain('aria-pressed="true"')
    expect(on).toContain("Dejar de seguir a Banco Ejemplo")
  })
})
