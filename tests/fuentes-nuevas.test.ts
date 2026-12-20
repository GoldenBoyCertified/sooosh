import { describe, expect, it } from "vitest"
import { companyAlert } from "@/lib/sources/companies"
import { siteOf, judgeResponse } from "@/lib/tracking/liveness"
import { namesForeignCountry, SERVED_CODES } from "@/lib/jobs/geo"
import { externalToDraft } from "@/lib/sources/normalize"
import { fetchPortal, INFOEMPLEO, jobFromPage, MAGNETO, urlNumericId, type PortalConfig } from "@/lib/sources/portals/portal"
import { bukJobLinks, BUK_UA, fetchBuk } from "@/lib/sources/portals/buk"
import { parseRobots, isAllowed } from "@/lib/sources/portals/robots"
import type { ExternalJob } from "@/lib/sources/types"

const ld = (o: Record<string, unknown>) => `<html><script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", description: "<p>Requisitos</p><ul><li>SQL</li><li>Python</li></ul>", hiringOrganization: { name: "Acme" }, ...o })}</script></html>`
const res = (body: string, status = 200) => new Response(body, { status })

describe("alerta de empresas con error", () => {
  it("una suelta no alerta; 5 o el 20 % sí", () => {
    expect(companyAlert(0, 65)).toBe(false)
    expect(companyAlert(1, 65)).toBe(false)
    expect(companyAlert(4, 65)).toBe(false)
    expect(companyAlert(5, 65)).toBe(true)
    expect(companyAlert(12, 50)).toBe(true) // el caso real: Ashby y Workable, 12 a la vez
    expect(companyAlert(2, 8)).toBe(true) // 25 % de un directorio chico
    expect(companyAlert(0, 0)).toBe(false)
  })
})

describe("revisar una oferta guardada: ¿terminó en otro sitio?", () => {
  it("el «sitio» ignora subdominios y entiende com.co / com.mx", () => {
    expect(siteOf("job-boards.greenhouse.io")).toBe(siteOf("boards.greenhouse.io"))
    expect(siteOf("www.elempleo.com")).toBe("elempleo.com")
    expect(siteOf("empleo.com.co")).toBe("empleo.com.co")
    expect(siteOf("otro.com.co")).toBe("otro.com.co")
    expect(siteOf("empleo.com.co")).not.toBe(siteOf("otro.com.co"))
  })
  it("redirección a otro dominio con texto suficiente: «no se sabe», no «viva»", () => {
    const body = `<html><body><main>${"Buscamos analista de datos con experiencia en SQL y Python para nuestro equipo. ".repeat(12)}</main></body></html>`
    const v = judgeResponse({ status: 200, finalUrl: "https://parking-page.example/oferta", originalUrl: "https://portal.co/trabajo/analista-1", html: body })
    expect(v.state).toBe("unknown")
    expect(judgeResponse({ status: 200, finalUrl: "https://www.portal.co/trabajo/analista-1", originalUrl: "https://portal.co/trabajo/analista-1", html: body }).state).toBe("alive")
  })
})

describe("geografía de las ofertas importadas", () => {
  const job = (o: Partial<ExternalJob>): ExternalJob => ({ sourceKey: "x:y", sourceName: "x", externalId: "1", url: "https://x.co/1", title: "Analista de datos", description: "Requisitos:\n• SQL\n• Python", ...o }) as ExternalJob
  it("España entra al buscador (con región ES, sin «LATAM»); Alemania no", () => {
    expect(SERVED_CODES.has("ES") && SERVED_CODES.has("CO") && SERVED_CODES.has("MX")).toBe(true)
    expect(externalToDraft(job({ locationText: "Madrid", countries: ["ES"] }))!.draft).toMatchObject({ country: "ES", regions: ["ES"] })
    expect(externalToDraft(job({ locationText: "Berlin", countries: ["Alemania"] }))).toBeNull()
  })
  it("el país que declara la fuente manda sobre las ciudades del texto: «Guadalajara, ES» no es México", () => {
    const d = externalToDraft(job({ locationText: "Marchamalo, Guadalajara, ES", countries: ["ES"] }))!.draft
    expect(d).toMatchObject({ country: "ES", regions: ["ES"] })
  })
  it("una oferta en portugués no se importa", () => {
    const pt = "Buscamos pessoas com experiência em gestão. Você vai trabalhar na nossa equipe. Conhecimento em Excel é desejável. Formação em administração e ação comercial. Não é necessário experiência."
    expect(externalToDraft(job({ title: "Analista de Operações", description: pt, countries: ["BR"] }))).toBeNull()
  })
  it("el título que nombra un país no atendido se reconoce, salvo que nombre uno atendido", () => {
    expect(namesForeignCountry("10 plazas para fisioterapeutas en Alemania")).toBe(true)
    expect(namesForeignCountry("Desarrollador en Madrid, España")).toBe(false)
    expect(namesForeignCountry("Analista de datos")).toBe(false)
    expect(namesForeignCountry("Vendedor Francia y Bogotá")).toBe(false)
  })
})

describe("portales: orden de lectura, país por defecto y avisos de otro país", () => {
  it("urlNumericId: el número del aviso, al final o tras la barra", () => {
    expect(urlNumericId("https://www.infoempleo.com/ofertasdetrabajo/x/madrid/3194565/")).toBe(3194565)
    expect(urlNumericId("https://www.trabajando.cl/trabajo/6155885-ingeniero")).toBe(6155885)
    expect(urlNumericId("https://www.magneto365.com/co/empleos/asesor-comercial-1157183")).toBe(1157183)
    expect(urlNumericId("https://x.co/sin-numero")).toBe(0)
  })
  it("sin país en el JSON-LD usa el del portal; un aviso «en Alemania» se descarta", () => {
    const sinLugar = jobFromPage(INFOEMPLEO, "https://www.infoempleo.com/ofertasdetrabajo/a/b/3200001/", ld({ title: "Analista" }))!
    expect(sinLugar.countries).toEqual(["ES"])
    expect(sinLugar.externalId).toBe("3200001")
    expect(jobFromPage(INFOEMPLEO, "https://www.infoempleo.com/ofertasdetrabajo/a/b/3200002/", ld({ title: "10 plazas para fisioterapeutas en Alemania" }))).toBeNull()
  })
  it("con todos los cargos y techFirst: lo de tecnología va primero y, dentro, lo más reciente", async () => {
    const cfg: PortalConfig = { key: "t", name: "T", origin: "https://t.co", country: "CO", scope: "all", sitemaps: ["https://t.co/sitemap.xml"], jobUrl: /\/empleos\/[^/]+-\d+$/, titleFromUrl: (u) => u.split("/").pop()!.replace(/-\d+$/, "").replace(/-/g, " ") }
    const sm = `<urlset>${["cajero-100", "desarrollador-python-101", "mesero-102", "ingeniero-de-datos-99"].map((s, i) => `<url><loc>https://t.co/empleos/${s}</loc><lastmod>2026-11-0${i + 1}</lastmod></url>`).join("")}</urlset>`
    const asked: string[] = []
    const f = (async (u: string) => {
      asked.push(u)
      if (u.endsWith("/robots.txt")) return res("User-agent: *\nAllow: /")
      if (u.endsWith("sitemap.xml")) return res(sm)
      return res(ld({ title: "Cargo" }))
    }) as unknown as typeof fetch
    await fetchPortal(cfg, { fetchImpl: f, pauseMs: 0, techFirst: true, maxPages: 3 })
    const pages = asked.filter((u) => u.includes("/empleos/")).map((u) => u.split("/").pop())
    expect(pages).toEqual(["ingeniero-de-datos-99", "desarrollador-python-101", "mesero-102"]) // tecnología primero (la más reciente antes), luego lo demás; tope de 3
  })
  it("las configuraciones de Colombia y España declaran país y alcance", () => {
    // Sin `scope`: solo se descargan los avisos del sector (tecnología, diseño, datos, desarrollo, IA).
    expect(MAGNETO).toMatchObject({ country: "CO" })
    expect(MAGNETO.scope).toBeUndefined()
    expect(INFOEMPLEO.scope).toBeUndefined()
  })
})

describe("Buk: identidad acordada y lectura de tableros", () => {
  const ROBOTS = "User-agent: Twitterbot\nDisallow: *\nAllow: /s/*\nAllow: /trabaja-con-nosotros\n\nUser-agent: *\nDisallow: /"
  it("el grupo de Twitterbot permite lo acordado y «*» lo cierra; nuestro nombre va dentro del User-Agent", () => {
    expect(isAllowed(parseRobots(ROBOTS, "twitterbot"), "/s/AAjHsL6K4xLCVpAr")).toBe(true)
    expect(isAllowed(parseRobots(ROBOTS, "twitterbot"), "/trabaja-con-nosotros")).toBe(true)
    expect(isAllowed(parseRobots(ROBOTS, "twitterbot"), "/admin")).toBe(false)
    expect(isAllowed(parseRobots(ROBOTS), "/trabaja-con-nosotros")).toBe(false) // como SoooshBot, Buk lo cierra
    expect(BUK_UA.startsWith("Twitterbot/")).toBe(true)
    expect(BUK_UA).toContain("SoooshBot")
    expect(/^[\x20-\x7E]*$/.test(BUK_UA)).toBe(true) // cabecera HTTP: solo ASCII (incidente del 28-nov)
  })
  it("extrae los enlaces /s/ del subdominio, sin repetir ni mezclar otros dominios", () => {
    const html = `<a href="https://wompi.buk.co/s/AAA111">a</a><a href="https://wompi.buk.co/s/AAA111">a</a><a href="https://wompi.buk.co/s/BBB222">b</a><a href="https://otra.buk.co/s/CCC333">c</a>`
    expect(bukJobLinks(html, "wompi")).toEqual(["https://wompi.buk.co/s/AAA111", "https://wompi.buk.co/s/BBB222"])
  })
  it("lee un tablero con la identidad acordada, descarta el «Banco de Talentos» y se detiene ante un 403", async () => {
    const seen: { url: string; ua: string }[] = []
    const f = (async (u: string, init?: RequestInit) => {
      seen.push({ url: u, ua: String((init?.headers as Record<string, string>)["User-Agent"]) })
      if (u.endsWith("/robots.txt")) return res(ROBOTS)
      if (u.endsWith("/trabaja-con-nosotros")) return res(`<a href="https://wompi.buk.co/s/AAA111">1</a><a href="https://wompi.buk.co/s/BBB222">2</a><a href="https://wompi.buk.co/s/CCC333">3</a>`)
      if (u.endsWith("AAA111")) return res(ld({ title: "Desarrollador Full Stack", jobLocation: { address: { addressLocality: "Bogotá", addressCountry: "CO" } } }))
      if (u.endsWith("BBB222")) return res(ld({ title: "Banco de Talentos Dirección de Operaciones" }))
      return res("", 403)
    }) as unknown as typeof fetch
    const r = await fetchBuk({ fetchImpl: f, pauseMs: 0, tenants: [{ slug: "wompi", name: "Wompi", country: "CO" }] })
    expect(r.jobs.map((j) => j.title)).toEqual(["Desarrollador Full Stack"])
    expect((r.notes ?? []).join(" ")).toMatch(/403.*se detuvo/)
    expect(seen.every((x) => x.ua === BUK_UA)).toBe(true) // TODAS las peticiones, robots incluido, con la identidad acordada
  })
  it("si el robots.txt de un tablero no lo permite, no pide su página", async () => {
    const asked: string[] = []
    const f = (async (u: string) => { asked.push(u); return u.endsWith("/robots.txt") ? res("User-agent: *\nDisallow: /") : res("x") }) as unknown as typeof fetch
    const r = await fetchBuk({ fetchImpl: f, pauseMs: 0, tenants: [{ slug: "cerrada", name: "Cerrada", country: "CO" }] })
    expect(r.jobs).toEqual([])
    expect(asked).toEqual(["https://cerrada.buk.co/robots.txt"])
  })
})

describe("Hireline (México)", () => {
  it("toma las ofertas de México y saca el cargo de la dirección", async () => {
    const { HIRELINE } = await import("@/lib/sources/portals/portal")
    const url = "https://hireline.io/mx/empleos/disenador-ux-ui/106322"
    expect(HIRELINE.jobUrl.test(url)).toBe(true)
    expect(HIRELINE.jobUrl.test("https://hireline.io/co/empleos/x/1")).toBe(false)
    expect(HIRELINE.titleFromUrl(url)).toBe("disenador ux ui")
  })
})
