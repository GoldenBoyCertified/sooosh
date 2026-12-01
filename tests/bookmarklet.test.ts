import { readFileSync } from "node:fs"
import { parseHTML } from "linkedom"
import { describe, expect, it } from "vitest"
import { BOOKMARKLET_SITES, bookmarkletCode, bookmarkletExtractSource, bookmarkletHref, IMPORT_MAX_CHARS } from "@/lib/offer/bookmarklet"
import { decodeImportHash } from "@/lib/offer/imported"
import { SITES } from "@/lib/offer/extract"

const fx = (f: string) => readFileSync(`tests/fixtures/offers/${f}`, "utf8")
type Extract = (d: unknown, host: string, path: string, search: string, sel: string) => { text: string; source: string; url: string }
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
    expect(s).toContain('link.current?.setAttribute("href", bookmarkletHref(window.location.origin))')
    expect(s).toContain("draggable")
    expect(s).toContain("{!analyzed && <BookmarkletInstall />}")
    expect(s).not.toMatch(/href=\{?["']?javascript:/)
  })
  it("el asistente recibe la oferta al abrir (sin setState en efectos): precarga el texto, va al paso «Oferta» si ya hay CV y limpia el fragmento", () => {
    const w = src("components/wizard/wizard.tsx")
    expect(w).toContain("decodeImportHash(window.location.hash)")
    expect(w).toMatch(/imported && typeof window !== "undefined" && getSearchProfile\(\) \? 1 : 0/)
    expect(w).toContain("captureImportedFromLocation()")
    expect(w).toContain("Traída desde ${imported.source}")
  })
  it("la oferta recibida NO se analiza sola: la persona revisa el texto y pulsa «Analizar oferta»", () => {
    expect(src("components/wizard/wizard.tsx")).not.toMatch(/imported[\s\S]{0,300}\/api\/offer/)
    expect(src("lib/offer/imported.ts")).not.toContain("fetch(")
  })
})
