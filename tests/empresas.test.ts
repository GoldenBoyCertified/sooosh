import { describe, expect, it } from "vitest"
import { EMPRESAS, fetchEmpresas } from "@/lib/sources/portals/empresas"

const ld = (o: Record<string, unknown>) => `<html><script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", description: "<p>Requisitos</p><ul><li>SQL</li><li>Python</li></ul>", hiringOrganization: { name: "Terpel" }, ...o })}</script></html>`
const res = (body: string, status = 200) => new Response(body, { status })
const sitemap = (...locs: string[]) => `<?xml version="1.0"?><urlset>${locs.map((l) => `<url><loc>${l}</loc></url>`).join("")}</urlset>`

describe("sitios de empleo de empresas colombianas", () => {
  it("todas comparten fuente, país y un sitemap propio", () => {
    expect(EMPRESAS.length).toBeGreaterThanOrEqual(6)
    for (const s of EMPRESAS) {
      expect(s.key).toBe("empresas")
      expect(s.country).toBe("CO")
      expect(s.sitemaps).toEqual([`${s.origin}/sitemap.xml`])
    }
  })
  it("reconoce las direcciones de SuccessFactors y de Teamtailor, y saca el cargo de ellas", () => {
    const terpel = EMPRESAS.find((s) => s.name === "Terpel")!
    expect(terpel.jobUrl.test("https://trabajos.terpel.com/job/Bogot%C3%A1-T%C3%A9cnico-%28a%29-de-Optimizaci%C3%B3n-Comercial-DC/1440942100/")).toBe(true)
    expect(terpel.jobUrl.test("https://trabajos.terpel.com/search/")).toBe(false)
    expect(terpel.titleFromUrl("https://trabajos.terpel.com/job/Bogot%C3%A1-Analista-de-Datos/144094/")).toBe("Bogotá Analista de Datos")
    const sofka = EMPRESAS.find((s) => s.name === "Sofka")!
    expect(sofka.jobUrl.test("https://oportunidades.sofka.com.co/jobs/8802610-auxiliar-administrativo-operaciones")).toBe(true)
    expect(sofka.jobUrl.test("https://oportunidades.sofka.com.co/jobs")).toBe(false)
    expect(sofka.titleFromUrl("https://oportunidades.sofka.com.co/jobs/8802610-auxiliar-administrativo")).toBe("auxiliar administrativo")
  })
  it("lee cada sitio con la fuente común y un sitio roto no detiene a los demás", async () => {
    const terpel = EMPRESAS.find((s) => s.name === "Terpel")!
    const sofka = EMPRESAS.find((s) => s.name === "Sofka")!
    const choucair = EMPRESAS.find((s) => s.name === "Choucair")!
    const jobUrl = "https://trabajos.terpel.com/job/Bogota-Analista-de-Datos/111111/"
    const f = (async (u: string) => {
      if (u.endsWith("/robots.txt")) return res("", 404)
      if (u === "https://trabajos.terpel.com/sitemap.xml") return res(sitemap(jobUrl, "https://trabajos.terpel.com/search/"))
      if (u === jobUrl) return res(ld({ title: "Analista de Datos", jobLocation: { address: { addressLocality: "Bogotá", addressCountry: "CO" } } }))
      if (u.startsWith("https://oportunidades.sofka.com.co")) throw new Error("sin red")
      return res("", 503)
    }) as unknown as typeof fetch
    const r = await fetchEmpresas({ fetchImpl: f, pauseMs: 0, sites: [terpel, sofka, choucair] })
    expect(r.jobs.map((j) => [j.title, j.sourceKey, j.company])).toEqual([["Analista de Datos", "portal:empresas", "Terpel"]])
    expect(r.complete).toBe(false) // no se cierra nada por «no aparecer»
    expect((r.notes ?? []).join(" ")).toMatch(/Sofka/)
  })
})
