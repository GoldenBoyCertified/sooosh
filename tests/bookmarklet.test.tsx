import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { parseHTML } from "linkedom"
import { describe, expect, it } from "vitest"
import { attachBookmarklet, BOOKMARKLET_SITES, BOOKMARKLET_VERSION, bookmarkletCode, bookmarkletExtractSource, bookmarkletHref, IMPORT_MAX_CHARS } from "@/lib/offer/bookmarklet"
import { applyUrl, decodeImportHash, importNote } from "@/lib/offer/imported"
import { SITES } from "@/lib/offer/extract"

const fx = (f: string) => readFileSync(`tests/fixtures/offers/${f}`, "utf8")
type Extract = (d: unknown, host: string, path: string, search: string, sel: string, depth?: number) => { text: string; source: string; url: string; diag?: string }
const extract = new Function(`${bookmarkletExtractSource}; return sooooshExtract;`)() as Extract
const doc = (html: string) => parseHTML(html).document

describe("marcador · lectura de la página abierta", () => {
  it("Indeed: título, empresa y descripción de la oferta, sin el ruido de la página (empleos relacionados, cookies)", () => {
    const r = extract(doc(fx("indeed.html")), "co.indeed.com", "/viewjob", "?jk=abc123def456", "")
    expect(r.source).toBe("indeed")
    expect(r.text).toContain("Analista de Marketing Digital")
    expect(r.text).toContain("Hooli Perú")
    expect(r.text).toContain("Google Analytics")
    expect(r.text).not.toMatch(/Empleos relacionados|cookies|Community Manager/)
    expect(r.url).toBe("https://co.indeed.com/viewjob?jk=abc123def456")
  })
  it("página de resultados de Indeed (tu caso): el enlace de la oferta se arma con el `vjk` de la oferta elegida", () => {
    const r = extract(doc(fx("indeed.html")), "co.indeed.com", "/jobs", "?q=UX&l=Bogot%C3%A1&from=searchOnHP&vjk=cdeb3d009ba4d748", "")
    expect(r.url).toBe("https://co.indeed.com/viewjob?jk=cdeb3d009ba4d748")
  })
  it("LinkedIn y datos estructurados (JSON-LD) también se leen", () => {
    const li = extract(doc(fx("linkedin-empleo.html")), "www.linkedin.com", "/jobs/view/123", "", "")
    expect(li.text.length).toBeGreaterThan(100)
    const ld = extract(doc(fx("jsonld.html")), "empleo.ejemplo", "/1", "", "")
    expect(ld.source).toBe("datos de la oferta")
    expect(ld.text.length).toBeGreaterThan(80)
  })
  it("lo que la persona seleccionó manda sobre todo lo demás", () => {
    const sel = "Texto de la oferta que la persona seleccionó a mano. ".repeat(6)
    const r = extract(doc(fx("indeed.html")), "co.indeed.com", "/viewjob", "", sel)
    expect(r.source).toBe("selección")
    expect(r.text.startsWith("Texto de la oferta")).toBe(true)
  })
  it("sin datos ni selectores conocidos usa el contenido principal, y corta en 20 000 caracteres", () => {
    const r = extract(doc(`<html><body><nav>menú</nav><main>${"Requisito importante. ".repeat(2000)}</main></body></html>`), "empresa.ejemplo", "/c", "", "")
    expect(r.source).toBe("la página")
    expect(r.text.length).toBe(IMPORT_MAX_CHARS)
    expect(r.text).not.toContain("menú")
  })
  it("decodifica entidades de la descripción y respeta los saltos de lista", () => {
    const ld = { "@type": "JobPosting", title: "Diseñador", hiringOrganization: { name: "Acme &amp; Co" }, description: "<p>Requisitos &amp; funciones:</p><ul><li>Figma</li><li>Accesibilidad</li></ul>".repeat(4) }
    const r = extract(doc(`<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body></body></html>`), "x.ejemplo", "/", "", "")
    expect(r.text).toContain("Requisitos & funciones:")
    expect(r.text).toMatch(/• Figma\n• Accesibilidad/)
  })
})

describe("marcador · el código completo (como lo ejecuta Safari)", () => {
  function run(html: string, over: { host?: string; search?: string; sel?: string; popup?: boolean } = {}) {
    const alerts: string[] = []
    const copied: string[] = []
    let opened = ""
    const win = { getSelection: () => over.sel ?? "", open: (u: string) => ((opened = u), over.popup === false ? null : {}) }
    const loc = { hostname: over.host ?? "co.indeed.com", pathname: "/viewjob", search: over.search ?? "?jk=abc123def456" }
    const nav = { clipboard: { writeText: (t: string) => void copied.push(t) } }
    new Function("document", "location", "window", "alert", "btoa", "unescape", "encodeURIComponent", "navigator", bookmarkletCode("http://localhost:3000"))(doc(html), loc, win, (m: string) => alerts.push(m), btoa, unescape, encodeURIComponent, nav)
    return { alerts, copied, opened }
  }
  it("abre la app con la oferta en el fragmento y la app la decodifica idéntica (con tildes y símbolos)", () => {
    const { opened, alerts } = run(fx("indeed.html"))
    expect(alerts).toEqual([])
    expect(opened.startsWith("http://localhost:3000/#oferta=")).toBe(true)
    const got = decodeImportHash(new URL(opened).hash)
    expect(got?.source).toBe("indeed")
    expect(got?.text).toContain("Analista de Marketing Digital")
    expect(got?.text).toContain("Hooli Perú")
    expect(got?.url).toBe("https://co.indeed.com/viewjob?jk=abc123def456")
  })
  it("si la página no tiene oferta, avisa con claridad y no abre nada", () => {
    const { opened, alerts } = run("<html><body><main>Hola</main></body></html>")
    expect(opened).toBe("")
    expect(alerts[0]).toMatch(/No encontré el texto de la oferta/)
  })
  it("si el navegador bloquea la ventana, copia la oferta y lo dice", () => {
    const { copied, alerts } = run(fx("indeed.html"), { popup: false })
    expect(copied[0]).toContain("Analista de Marketing Digital")
    expect(alerts[0]).toMatch(/bloqueó la ventana/)
  })
  it("el enlace arrastrable es una dirección javascript: válida (sin saltos de línea) que contiene el código", () => {
    const href = bookmarkletHref("http://localhost:3000")
    expect(href.startsWith("javascript:")).toBe(true)
    expect(href).not.toMatch(/[\n\r ]/)
    expect(decodeURIComponent(href.slice("javascript:".length))).toBe(bookmarkletCode("http://localhost:3000"))
  })
  it("los selectores del marcador incluyen los del lector del servidor (no se desalinean)", () => {
    const pairs: [string, string][] = [["indeed", "indeed"], ["linkedin-empleo", "linkedin"], ["greenhouse", "greenhouse"], ["lever", "lever"], ["workable", "workable"], ["computrabajo", "computrabajo"]]
    for (const [server, mark] of pairs) {
      const a = SITES.find((s) => s.name === server)!
      const b = BOOKMARKLET_SITES.find((s) => s.n === mark)!
      for (const sel of a.body) expect(b.b as readonly string[], `${server}: ${sel}`).toContain(sel)
    }
  })
})

describe("recepción en la app · decodeImportHash", () => {
  const enc = (t: string) => btoa(unescape(encodeURIComponent(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
  const OK = "Oferta de diseño de producto con requisitos y funciones. ".repeat(6)
  it("acepta una oferta válida y limpia la fuente", () => {
    const r = decodeImportHash(`#oferta=${enc(OK)}&fuente=${encodeURIComponent("indeed<script>")}&url=${encodeURIComponent("https://co.indeed.com/viewjob?jk=1")}`)
    expect(r?.text).toBe(OK.trim())
    expect(r?.source).toBe("indeedscript")
    expect(r?.url).toBe("https://co.indeed.com/viewjob?jk=1")
  })
  it("rechaza lo que no sirve: texto muy corto o muy largo, base64 inválido, bytes que no son UTF-8, sin parámetro", () => {
    expect(decodeImportHash(`#oferta=${enc("corto")}`)).toBeNull()
    expect(decodeImportHash(`#oferta=${enc("x".repeat(IMPORT_MAX_CHARS + 10))}`)).toBeNull()
    expect(decodeImportHash("#oferta=@@@no-es-base64")).toBeNull()
    expect(decodeImportHash(`#oferta=${btoa(String.fromCharCode(0xff, 0xfe, 0xfd).repeat(100)).replace(/=+$/, "")}`)).toBeNull()
    expect(decodeImportHash("#otra=cosa")).toBeNull()
    expect(decodeImportHash("")).toBeNull()
  })
  it("el enlace solo se acepta si es http(s): un javascript: o data: se ignora (el texto sí llega, como texto)", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "no es url"]) {
      const r = decodeImportHash(`#oferta=${enc(OK)}&url=${encodeURIComponent(bad)}`)
      expect(r?.url).toBeUndefined()
      expect(r?.text).toBe(OK.trim())
    }
  })
})

describe("la app: instalar y recibir", () => {
  const src = (f: string) => readFileSync(f, "utf8")
  it("el paso «Oferta» ofrece instalar el marcador: enlace arrastrable cuyo href se pone ya montado (React bloquea `javascript:` como href) y solo mientras la oferta no está analizada", () => {
    const s = src("components/steps/step-offer.tsx")
    expect(s).toContain("function BookmarkletInstall()")
    expect(s).toContain("attachBookmarklet(el, window.location.origin)")
    expect(s).toContain("<a ref={link} draggable") // ref: se aplica cuando el enlace aparece, no al montar el bloque
    expect(s).not.toMatch(/link\.current\?\.setAttribute/)
    expect(s).toContain("draggable")
    expect(s).toContain("{!analyzed && <BookmarkletInstall />}")
    expect(s).not.toMatch(/href=\{?["']?javascript:/)
  })
  it("el asistente ya no trabaja la oferta del favorito: pasa el fragmento a /oferta (los favoritos instalados apuntan a la raíz)", () => {
    const w = src("components/wizard/wizard.tsx")
    expect(w).toContain("decodeImportHash(window.location.hash)")
    expect(w).toContain("window.location.replace(`/oferta${window.location.hash}`)")
    expect(w).not.toContain("importNote(")
  })
  it("la pantalla /oferta analiza sola lo recibido (etapas reales), limpia el fragmento y NO guarda: guardar es un gesto con el ícono", () => {
    const o = src("components/offers/offer-import.tsx")
    expect(o).toContain("decodeImportHash(window.location.hash)")
    expect(o).toContain("captureImportedFromLocation()")
    expect(o).toContain("stream: true")
    // trackOffer solo se llama dentro de `save`, que solo dispara el ícono de la cabecera
    expect(o.match(/trackOffer\(/g)).toHaveLength(1)
    expect(o).toMatch(/const save = async \(\) => \{[\s\S]*trackOffer\(/)
    expect(o).not.toContain("return () => abort.current?.abort()") // en modo estricto cancelaba la lectura y no se reintentaba
    expect(src("lib/offer/imported.ts")).not.toContain("fetch(")
  })
})

describe("el error que impedía arrastrar el botón (30-nov-2026)", () => {
  it("el contenido de un desplegable cerrado NO está en la página: por eso un efecto al montar no encontraba el enlace", async () => {
    const { Collapsible, CollapsibleContent, CollapsibleTrigger } = await import("@/components/ui/collapsible")
    const closed = renderToStaticMarkup(<Collapsible><CollapsibleTrigger>t</CollapsibleTrigger><CollapsibleContent><a id="x">enlace</a></CollapsibleContent></Collapsible>)
    expect(closed).not.toContain('id="x"')
  })
  it("attachBookmarklet le pone al enlace la dirección javascript: del marcador cuando aparece (y no falla con null)", () => {
    const a = parseHTML("<html><body><a>Enviar</a></body></html>").document.querySelector("a")!
    attachBookmarklet(a as unknown as HTMLElement, "http://localhost:3000")
    expect(a.getAttribute("href")?.startsWith("javascript:")).toBe(true)
    expect(decodeURIComponent(a.getAttribute("href")!.slice("javascript:".length))).toBe(bookmarkletCode("http://localhost:3000"))
    expect(() => attachBookmarklet(null, "http://localhost:3000")).not.toThrow()
  })
})

/** Página de resultados con lista a la izquierda y detalle a la derecha, como la de tu captura de Indeed, SIN los ids/clases que conocemos (el caso que falló en la prueba real). */
const card = (jk: string, title: string, company: string) => `<li><div data-jk="${jk}"><span>Postúlate rápidamente</span><h2>${title}</h2><div>${company}</div><div>Bogotá, Cundinamarca</div></div></li>`
const DETAIL = `<p>Requisitos</p><ul>${[
  "Experiencia construyendo wireframes de baja y alta fidelidad.",
  "Experiencia desarrollando prototipos interactivos y validando flujos de navegación.",
  "Conocimientos de diseño responsivo y adaptación a diferentes dispositivos.",
  "Experiencia construyendo y manteniendo Design Systems.",
  "Experiencia realizando pruebas de usabilidad y aplicando mejoras.",
  "Conocimientos de accesibilidad digital y estándares WCAG.",
].map((x) => `<li>${x}</li>`).join("")}</ul><p>Responsabilidades principales</p><ul>${["Analizar las necesidades de los usuarios.", "Diseñar arquitectura de información y flujos de navegación.", "Construir wireframes, mockups y prototipos interactivos."].map((x) => `<li>${x}</li>`).join("")}</ul><p>Lugar de trabajo: Híbrido en Bogotá, Cundinamarca</p>`
const LIST = `<header><nav><a>Inicio</a><a>Evaluaciones de empresa</a><a>Buscar salarios</a><a>Iniciar sesión</a><a>Empresas / Publicar empleos</a></nav></header>
<div><button>Sueldo</button><button>Ubicación</button><button>Tipo de empleo</button></div>
<div><h2>Empleos de UX en Bogotá, Cundinamarca</h2><p>Clasificar por: relevancia - fecha</p><ul>${card("aaa111", "Staff Product Designer", "Nubank")}${card("bbb222", "Desarrollador Web", "Room4 Media")}${card("ccc333", "UI/UX Designer", "SellCord")}${card("ab12cd34ef567890", "Especialista UX/UI Senior / Product Designer", "Socius Colombia SAS")}${card("ddd444", "Product Owner", "Amaris Consulting")}${card("eee555", "Product Manager", "NielsenIQ")}</ul></div>`

describe("páginas de lista + detalle sin selectores conocidos (lo que falló con Indeed real)", () => {
  const SEARCH = "?q=UX&l=Bogot%C3%A1&vjk=ab12cd34ef567890"
  const noise = ["Desarrollador Web", "Room4 Media", "Evaluaciones de empresa", "Clasificar por", "Buscar salarios", "Iniciar sesión", "SellCord"]
  it("elige el detalle de la oferta y deja fuera el menú, los filtros y las tarjetas de las otras ofertas", () => {
    const html = `<html><body>${LIST.replace("</header>", "</header><main>")}<section><h1>Especialista UX/UI Senior / Product Designer</h1><div>Socius Colombia SAS</div><button>Postularse mediante Indeed</button><div>${DETAIL}</div></section></main></body></html>`
    const r = extract(doc(html), "co.indeed.com", "/jobs", SEARCH, "")
    expect(r.source).toBe("bloque principal")
    expect(r.text).toContain("wireframes de baja y alta fidelidad")
    expect(r.text).toContain("Responsabilidades principales")
    expect(r.text).toContain("Híbrido en Bogotá")
    for (const n of noise) expect(r.text, n).not.toContain(n)
    expect(r.diag).toMatch(/puntaje/)
  })
  it("si el encabezado (título y empresa) solo está en la tarjeta de la lista, lo trae de ahí usando el identificador de la oferta elegida", () => {
    const html = `<html><body><main>${LIST}<section><div>${DETAIL}</div></section></main></body></html>`
    const r = extract(doc(html), "co.indeed.com", "/jobs", SEARCH, "")
    expect(r.text.startsWith("Especialista UX/UI Senior / Product Designer")).toBe(true)
    expect(r.text).toContain("Socius Colombia SAS")
    expect(r.text).not.toMatch(/Postúlate rápidamente/)
    expect(r.text).toContain("pruebas de usabilidad")
    expect(r.text).not.toContain("Room4 Media")
  })
  it("si el detalle vive en un iframe del mismo sitio, lo lee de ahí", () => {
    const top = doc(`<html><body>${LIST}<iframe id="detalle"></iframe></body></html>`)
    const inner = doc(`<html><body><h1>Especialista UX/UI Senior</h1><div>${DETAIL}</div></body></html>`)
    ;(top.querySelector("iframe") as unknown as { contentDocument: unknown }).contentDocument = inner
    const r = extract(top, "co.indeed.com", "/jobs", SEARCH, "")
    expect(r.diag).toMatch(/iframe 0\/1/)
    expect(r.text).toContain("accesibilidad digital")
    expect(r.text).not.toContain("Room4 Media")
  })
  it("una lista SIN detalle no se confunde con una oferta (se repiten líneas por tarjeta): cae al último recurso y lo dice en el diagnóstico", () => {
    const r = extract(doc(`<html><body><main>${LIST}</main></body></html>`), "co.indeed.com", "/jobs", "?q=UX", "")
    expect(r.source).toBe("la página")
    expect(r.diag).toMatch(/sin bloque claro/)
  })
})

describe("lo que se le dice a la persona al recibir la oferta", () => {
  const T = "Especialista UX/UI Senior / Product Designer\n" + "Requisitos y funciones del puesto de diseño de producto. ".repeat(8)
  it("dice qué detectó (el cargo) y pide confirmar que sea la oferta correcta", () => {
    const n = importNote({ text: T, source: "bloque principal" })
    expect(n).toContain("«Especialista UX/UI Senior / Product Designer»")
    expect(n).toMatch(/Revisa que sea la oferta correcta/)
  })
  it("si no pudo aislar la oferta, lo dice claro, explica qué hacer y deja la nota técnica para diagnosticar", () => {
    const n = importNote({ text: T, source: "la página", diag: "sin bloque claro (12 bloques, mejor puntaje 3)" })
    expect(n).toMatch(/No pude aislar la oferta/)
    expect(n).toMatch(/selecciona su texto/)
    expect(n).toContain("sin bloque claro")
  })
})

describe("ancla por encabezados del HTML y versión del favorito (30-nov-2026)", () => {
  const PANE = `<div><h1>Especialista UX/UI Senior / Product Designer – Plataformas de Gestión Documental</h1><div>Socius Colombia SAS</div><div>Bogotá, Cundinamarca</div><div>$1.500.000 - $7.800.000 por mes - Tiempo completo</div><button>Postularse mediante Indeed</button>
<div><h2>Detalles del empleo</h2><p>$1.500.000 - $7.800.000 por mes</p><p>Tiempo completo</p><p>De Bogotá, Cundinamarca</p></div>
<div><h2>Descripción completa del empleo</h2><h3>Descripción del cargo</h3><p>Buscamos un Especialista UX/UI Senior con experiencia en investigación, diseño de experiencia de usuario y construcción de interfaces para plataformas empresariales, idealmente en soluciones de gestión documental, sistemas bancarios o aplicaciones de gestión de información.</p><p>El profesional será responsable de diseñar experiencias digitales intuitivas, eficientes y consistentes para una plataforma de gestión documental, considerando funcionalidades de búsqueda, consulta, clasificación, carga, visualización y recuperación de documentos.</p></div></div>`
  it("con el encabezado «Descripción completa del empleo» elige el panel de la oferta COMPLETO (título, empresa, sueldo y descripción) y deja fuera menú, filtros y las otras tarjetas", () => {
    const html = `<html><body>${LIST.replace("</header>", "</header><main>")}<section>${PANE}</section></main></body></html>`
    const r = extract(doc(html), "co.indeed.com", "/jobs", "?q=UX&vjk=ab12cd34ef567890", "")
    expect(r.diag).toMatch(/^ancla «Descripción completa del empleo»/)
    expect(r.text).toContain("Socius Colombia SAS")
    expect(r.text).toContain("$1.500.000 - $7.800.000 por mes")
    expect(r.text).toContain("Buscamos un Especialista UX/UI Senior")
    expect(r.text.startsWith("Especialista UX/UI Senior / Product Designer")).toBe(true)
    for (const n of ["Desarrollador Web", "Room4 Media", "Evaluaciones de empresa", "Clasificar por", "Buscar salarios", "SellCord"]) expect(r.text, n).not.toContain(n)
  })
  it("el marcador manda su versión y la app avisa cuando el favorito es de una versión anterior (los favoritos viejos no la traen)", () => {
    const T = "Especialista UX/UI Senior\n" + "Requisitos y funciones del puesto de diseño de producto. ".repeat(8)
    const enc = (t: string) => btoa(unescape(encodeURIComponent(t))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
    expect(bookmarkletCode("http://localhost:3000")).toContain(`&v=${BOOKMARKLET_VERSION}`)
    const viejo = decodeImportHash(`#oferta=${enc(T)}&fuente=la%20p%C3%A1gina`)
    expect(viejo?.v).toBeUndefined()
    expect(importNote({ text: T, source: "bloque principal", v: viejo?.v })).toMatch(/favorito es de una versión anterior/)
    expect(importNote({ text: T, source: "bloque principal", v: 2 })).toMatch(/versión anterior/)
    const nuevo = decodeImportHash(`#oferta=${enc(T)}&fuente=indeed&v=${BOOKMARKLET_VERSION}`)
    expect(nuevo?.v).toBe(BOOKMARKLET_VERSION)
    expect(importNote({ text: T, source: "bloque principal", v: nuevo?.v })).not.toMatch(/versión anterior/)
  })
  it("el código completo, con una página de lista + detalle, abre la app con la oferta aislada y su versión", () => {
    const alerts: string[] = []
    let opened = ""
    const html = `<html><body>${LIST.replace("</header>", "</header><main>")}<section>${PANE}</section></main></body></html>`
    new Function("document", "location", "window", "alert", "btoa", "unescape", "encodeURIComponent", "navigator", bookmarkletCode("http://localhost:3000"))(doc(html), { hostname: "co.indeed.com", pathname: "/jobs", search: "?q=UX&vjk=ab12cd34ef567890" }, { getSelection: () => "", open: (u: string) => ((opened = u), {}) }, (m: string) => alerts.push(m), btoa, unescape, encodeURIComponent, {})
    expect(alerts).toEqual([])
    const got = decodeImportHash(new URL(opened).hash)
    expect(got?.v).toBe(BOOKMARKLET_VERSION)
    expect(got?.text).toContain("Buscamos un Especialista UX/UI Senior")
    expect(got?.text).not.toContain("Room4 Media")
    expect(importNote(got!)).toContain("«Especialista UX/UI Senior / Product Designer")
  })
})

describe("empresa y lugar de la cabecera (versión 4, 1-dic-2026)", () => {
  const meta = new Function(`${bookmarkletExtractSource}; return sooooshMeta;`)() as (d: unknown, host: string, depth?: number, hint?: string) => { empresa: string; lugar: string }
  it("Indeed: la empresa y el lugar salen de la cabecera de la página, no del texto del bloque", () => {
    const d = doc('<h1>Especialista UX/UI Senior / Product Designer – Plataformas de Gestión Documental</h1><div data-testid="inlineHeader-companyName"><a>Socius Colombia SAS</a></div><div data-testid="inlineHeader-companyLocation">Bogotá, Cundinamarca</div>')
    expect(meta(d, "co.indeed.com")).toEqual({ empresa: "Socius Colombia SAS", lugar: "Bogotá, Cundinamarca" })
  })
  it("Indeed real (1-dic-2026): la empresa es un div `vj-company-name` y el lugar es el div que le sigue", () => {
    const d = doc('<div data-testid="company-info-metadata"><div class="a"><div class="b"><div dir="ltr" data-testid="vj-company-name">Socius Colombia SAS</div><div dir="ltr">Bogotá, Cundinamarca</div></div></div></div>')
    expect(meta(d, "co.indeed.com")).toEqual({ empresa: "Socius Colombia SAS", lugar: "Bogotá, Cundinamarca" })
  })
  it("Indeed con otro diseño: la empresa es el enlace a su página (/cmp/) más cercano al título, no el de otra tarjeta", () => {
    const d = doc('<div class="lista"><a href="/cmp/Otra-Empresa">Otra Empresa</a></div><div class="detalle"><div><h1 class="jobsearch-JobInfoHeader-title">Cargo X</h1><a href="/cmp/Socius-Colombia">Socius Colombia SAS</a></div></div>')
    expect(meta(d, "co.indeed.com").empresa).toBe("Socius Colombia SAS")
  })
  it("página de resultados: los datos estructurados de OTRA oferta (la primera de la lista) no se usan; manda la empresa del detalle abierto", () => {
    const ld = '<script type="application/ld+json">{"@type":"JobPosting","title":"Staff Product Designer","hiringOrganization":{"name":"Nubank"}}</script>'
    const d = doc(`${ld}<div class="card"><h1>Staff Product Designer</h1><div data-testid="company-name">Nubank</div></div><div><div data-testid="vj-company-name">Socius Colombia SAS</div></div>`)
    expect(meta(d, "co.indeed.com", 0, "Especialista UX/UI Senior").empresa).toBe("Socius Colombia SAS")
    // sin selector del detalle, tampoco se toma la empresa de la tarjeta (ni el «h1» genérico ni el JSON-LD de otro título)
    const d2 = doc(`${ld}<div class="card"><h1>Staff Product Designer</h1><div data-testid="company-name">Nubank</div></div>`)
    expect(meta(d2, "co.indeed.com", 0, "Especialista UX/UI Senior").empresa).toBe("")
  })
  it("datos estructurados: hiringOrganization y la dirección", () => {
    const d = doc('<script type="application/ld+json">{"@type":"JobPosting","title":"X","hiringOrganization":{"name":"Hooli"},"jobLocation":{"address":{"addressLocality":"Lima","addressRegion":"Lima"}}}</script>')
    expect(meta(d, "empleo.ejemplo", 0, "X")).toEqual({ empresa: "Hooli", lugar: "Lima, Lima" })
  })
  it("si la página no la trae, queda vacía (nunca se inventa)", () => {
    expect(meta(doc("<p>nada</p>"), "co.indeed.com")).toEqual({ empresa: "", lugar: "" })
  })
  it("el favorito la envía en el enlace y la app la valida", () => {
    const code = bookmarkletCode("https://app.test")
    expect(code).toContain("&empresa=")
    expect(code).toContain("sooooshMeta(document, location.hostname, 0,")
    const text = "Texto de la oferta. ".repeat(20)
    const b64 = Buffer.from(text, "utf8").toString("base64url")
    const o = decodeImportHash(`#oferta=${b64}&fuente=indeed&empresa=${encodeURIComponent("Socius Colombia SAS")}&lugar=${encodeURIComponent("Bogotá, Cundinamarca")}&v=4`)!
    expect(o.company).toBe("Socius Colombia SAS")
    expect(o.where).toBe("Bogotá, Cundinamarca")
  })
})

describe("destino directo del botón «Postularse» (versión 8, 1-dic-2026)", () => {
  const getApply = new Function(`${bookmarkletExtractSource}; return sooooshApplyUrl;`)() as (d: unknown, host: string) => string
  const link = "https://smartapply.indeed.com/beta/indeedapply/applybyapplyablejobid?indeedApplyableJobId=abc&iaUid=1k8&pingbackUrl=https%3A%2F%2Fgdc.indeed.com%2Fconv"
  it("Indeed: lee el enlace del botón del detalle abierto", () => {
    const d = doc(`<a data-testid="viewjob-indeed-apply" href="${link.replace(/&/g, "&amp;")}"><div>Postularse mediante Indeed</div></a>`)
    expect(getApply(d, "co.indeed.com")).toBe(link)
  })
  it("sin el botón, en otro sitio o con un destino que no es de indeed.com devuelve vacío", () => {
    expect(getApply(doc("<p>x</p>"), "co.indeed.com")).toBe("")
    expect(getApply(doc(`<a data-testid="viewjob-indeed-apply" href="${link}">x</a>`), "www.linkedin.com")).toBe("")
    expect(getApply(doc('<a data-testid="viewjob-indeed-apply" href="https://evil.example/x">x</a>'), "co.indeed.com")).toBe("")
  })
  it("la app solo acepta https de indeed.com (un fragmento armado a mano no puede mandar a otro sitio)", () => {
    expect(applyUrl(link)).toBe(link)
    expect(applyUrl("https://evil.example/indeed.com")).toBeUndefined()
    expect(applyUrl("https://indeed.com.evil.example/x")).toBeUndefined()
    expect(applyUrl("http://smartapply.indeed.com/x")).toBeUndefined()
    expect(applyUrl("javascript:alert(1)")).toBeUndefined()
    expect(applyUrl(null)).toBeUndefined()
  })
  it("el favorito la envía y no se guarda en la cuenta", () => {
    expect(bookmarkletCode("https://app.test")).toContain("&postular=")
    const src = readFileSync("components/offers/offer-import.tsx", "utf8")
    expect(src).toMatch(/trackOffer\(\{ url: source\.url, offer, text: r\.text \}\)/)
  })
})
