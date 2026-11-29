import { describe, expect, it } from "vitest"
import { htmlToText, jobPostingFromJsonLd, jobPostingFromMicrodata, jobPostingFromPage } from "@/lib/offer/html"
import { externalToDraft } from "@/lib/sources/normalize"
import { jobFromPage, type PortalConfig } from "@/lib/sources/portals/portal"
import { judgeResponse } from "@/lib/tracking/liveness"

/** Estructura de un sitio de carreras alojado de SuccessFactors (Terpel), simplificada. */
const SF = `<html><body><div class="jobDisplayShell" itemscope="itemscope" itemtype="http://schema.org/JobPosting"><span itemprop="jobLocation" itemscope itemtype="http://schema.org/Place"><span itemprop="address" itemscope itemtype="http://schema.org/PostalAddress"><meta itemprop="addressLocality" content="Bogotá"><meta itemprop="addressRegion" content="DC"><meta itemprop="addressCountry" content="CO"></span></span><meta itemprop="datePosted" content="Sat Nov 14 08:00:00 UTC 2026"><meta itemprop="validThrough" content="Tue Dec 01 05:00:00 UTC 2026"><meta itemprop="hiringOrganization" content="Terpel">
<div class="jobDisplay"><h1 id="job-title" itemprop="title">Técnico (a) de Optimización Comercial</h1>
<span class="jobdescription" itemprop="description"><p><span><strong>En Terpel estamos comprometidos.</strong></span></p><p><span>Funciones:</span></p><ul><li><span>Analizar indicadores de venta</span></li><li><span>Coordinar con las estaciones</span></li></ul><p>Requisitos:</p><ul><li>Técnico en administración</li><li>2 años de experiencia</li></ul></span>
</div></div><footer>otra cosa</footer></body></html>`

const cfg: Pick<PortalConfig, "key" | "country"> = { key: "terpel", country: "CO" }

describe("microdatos schema.org/JobPosting (sitios de carreras de SuccessFactors)", () => {
  it("lee título, empresa, lugar, fechas y la descripción completa aunque tenga etiquetas anidadas", () => {
    const j = jobPostingFromMicrodata(SF)!
    expect(j.title).toBe("Técnico (a) de Optimización Comercial")
    expect(j.company).toBe("Terpel")
    expect(j.ld).toMatchObject({ location: "Bogotá, DC, CO", datePosted: "2026-11-14", validThrough: "2026-12-01" })
    expect(j.description).toContain("Analizar indicadores de venta")
    expect(j.description).toContain("2 años de experiencia") // llegó hasta el cierre real, no se cortó en el primer </span>
    expect(j.description).not.toContain("otra cosa")
  })
  it("sin microdatos o sin descripción: null", () => {
    expect(jobPostingFromMicrodata("<html><body>nada</body></html>")).toBeNull()
    expect(jobPostingFromMicrodata(`<div itemscope itemtype="http://schema.org/JobPosting"><h1 itemprop="title">X</h1></div>`)).toBeNull()
  })
  it("el JSON-LD sigue mandando; los microdatos solo son el respaldo", () => {
    const both = `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Desde JSON-LD", description: "<p>x</p>" })}</script>${SF}`
    expect(jobPostingFromPage(both)!.title).toBe("Desde JSON-LD")
    expect(jobPostingFromJsonLd(SF)).toBeNull()
    expect(jobPostingFromPage(SF)!.title).toBe("Técnico (a) de Optimización Comercial")
  })
  it("el lector de portales arma una oferta de Colombia con fechas y la lista de requisitos", () => {
    const j = jobFromPage(cfg, "https://trabajos.terpel.com/job/Bogota-Tecnico/1440942100/", SF)!
    expect(j).toMatchObject({ title: "Técnico (a) de Optimización Comercial", company: "Terpel", postedAt: "2026-11-14", validThrough: "2026-12-01", countries: ["CO"] })
    const d = externalToDraft(j)!.draft
    expect(d).toMatchObject({ country: "CO", validThrough: "2026-12-01" })
    expect(d.offer.requirements).toEqual(expect.arrayContaining(["Técnico en administración", "2 años de experiencia"]))
  })
  it("el texto de una oferta pegada por enlace sale de los microdatos", () => {
    const t = htmlToText(SF)
    expect(t).toContain("Técnico (a) de Optimización Comercial")
    expect(t).toContain("Coordinar con las estaciones")
  })
  it("la revisión de vigencia lee la fecha de vencimiento de los microdatos: vencida = cerrada", () => {
    const v = judgeResponse({ status: 200, finalUrl: "https://t.co/job/x/1/", originalUrl: "https://t.co/job/x/1/", html: SF.replace("Funciones:", "Funciones: ".repeat(40)), now: new Date("2027-01-15") })
    expect(v).toMatchObject({ state: "dead", declared: true })
  })
})
