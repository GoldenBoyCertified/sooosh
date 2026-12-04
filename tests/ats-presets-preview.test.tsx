import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { getDocumentProxy, renderPageAsImage } from "unpdf"
import { POST } from "@/app/api/ats/route"
import { CvDesignSettings } from "@/components/settings/cv-design-settings"
import { DEFAULT_DESIGN, DEFAULT_PRESET_ID, DESIGN_PRESETS, applyPreset, matchPreset } from "@/lib/ats/design"
import { renderAtsDocx } from "@/lib/ats/docx"
import { atsFileName } from "@/lib/ats/filename"
import { buildAtsDoc } from "@/lib/ats/model"
import { renderPdfFit } from "@/lib/ats/render"
import { extractFile } from "@/lib/ats/extract"
import { SAMPLE_CV } from "@/lib/ats/sample-cv"
import { atsToText } from "@/lib/ats/text"
import { combineReports, verifyAtsFile } from "@/lib/ats/verify"

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} })
})
afterEach(() => vi.unstubAllGlobals())

const req = (body: unknown) => new Request("http://x/api/ats", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } })

describe("diseños listos (botones de opción)", () => {
  it("hay varios, uno solo va marcado por defecto y «Clásico» es el de siempre", () => {
    expect(DESIGN_PRESETS.length).toBeGreaterThanOrEqual(8)
    expect(new Set(DESIGN_PRESETS.map((p) => p.id)).size).toBe(DESIGN_PRESETS.length)
    expect(DEFAULT_PRESET_ID).toBe("clasico")
    expect(matchPreset(DEFAULT_DESIGN)?.id).toBe("clasico")
  })
  it("elegir un diseño cambia la tipografía y el espaciado y respeta el tamaño de hoja, el pie y «no partir puestos»", () => {
    const base = { ...DEFAULT_DESIGN, paper: "Letter" as const, footer: "pages" as const, keepTogether: true }
    const out = applyPreset(base, DESIGN_PRESETS.find((p) => p.id === "formal")!)
    expect(out).toMatchObject({ font: "Times New Roman", bodyPt: 11, headings: "upper", paper: "Letter", footer: "pages", keepTogether: true, pages: "auto" })
    expect(applyPreset(base, DESIGN_PRESETS.find((p) => p.id === "una-hoja")!).pages).toBe("one")
    expect(matchPreset(out)?.id).toBe("formal")
    expect(matchPreset({ ...out, bodyPt: 12 })).toBeNull() // ajustado a mano → «Personalizado»
  })
  it("cada diseño cumple el formato ATS (PDF y Word, 90 % o más) y no pasa de 4 hojas con el CV largo de ejemplo", async () => {
    for (const p of DESIGN_PRESETS) {
      const d = applyPreset(DEFAULT_DESIGN, p)
      const doc = buildAtsDoc(SAMPLE_CV, { headings: d.headings })
      const expected = atsToText(doc, d.bullet)
      const r = await renderPdfFit(doc, d)
      const docx = await renderAtsDocx(doc, r.design)
      const reps = await Promise.all([
        verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: expected }),
        verifyAtsFile({ file: docx, fileName: atsFileName(doc, "docx"), cv: SAMPLE_CV, expectedText: expected }),
      ])
      expect(r.pages, p.id).toBeLessThanOrEqual(4) // el CV de ejemplo es largo a propósito (3–4 hojas según el diseño)
      expect(combineReports(reps).percent, `${p.id}: ${reps.flatMap((x) => x.rules.filter((y) => y.status === "fail").map((y) => y.id)).join(",")}`).toBeGreaterThanOrEqual(90)
    }
  }, 240_000)
})

describe("vista previa del diseño", () => {
  it("devuelve el PDF real con el diseño elegido: con un CV de ejemplo si no hay CV, con el del usuario si lo hay", async () => {
    const sample = await (await POST(req({ action: "preview", design: { paper: "Letter" } }))).json()
    expect(sample.sample).toBe(true)
    const proxy = await getDocumentProxy(new Uint8Array(Buffer.from(sample.pdf, "base64")))
    const view = (await proxy.getPage(1)).view
    expect(Math.round(view[2])).toBe(612) // Carta: 8,5 pulgadas
    const mine = await (await POST(req({ action: "preview", cv: SAMPLE_CV, design: {} }))).json()
    expect(mine.sample).toBe(false)
    const a4 = await getDocumentProxy(new Uint8Array(Buffer.from(mine.pdf, "base64")))
    expect(Math.round((await a4.getPage(1)).view[2])).toBe(595) // A4
  }, 120_000)
  it("ese PDF se dibuja de verdad (no sale en blanco): PDF.js lo convierte en imagen con contenido", async () => {
    vi.unstubAllGlobals() // PDF.js en Node no debe ver el «window» de mentira de las otras pruebas
    const r = await (await POST(req({ action: "preview", design: {} }))).json()
    const img = await renderPageAsImage(new Uint8Array(Buffer.from(r.pdf, "base64")), 1, { canvasImport: () => import("@napi-rs/canvas"), scale: 2 })
    expect(img.byteLength).toBeGreaterThan(20_000)
  }, 120_000)
  it("«Personalizar diseño» es un panel a la izquierda con todos los ajustes y, a su derecha, la vista previa en vivo: solo la hoja, una a la vez, con botones y movimiento al pasar de hoja", () => {
    const studio = readFileSync("components/settings/design-studio.tsx", "utf8")
    expect(studio).toContain('side="left"')
    expect(studio).toContain("<DesignPreviewLayer")
    expect(studio).toContain("pointer-events-none") // transparente fuera de la columna de ajustes
    expect(studio).toContain("bg-transparent")
    expect(studio).toContain("data-[side=left]:sm:max-w-none") // el panel de shadcn limita su ancho a max-w-sm: ocupa toda la pantalla para que la hoja tenga sitio
    expect(studio).toContain("md:w-96") // angosto
    const layer = readFileSync("components/settings/design-preview-layer.tsx", "utf8")
    expect(layer).toContain("designPreviewClient(null") // la vista previa nunca usa los datos de la persona
    expect(layer).not.toContain("useSearchProfile")
    expect(layer).toContain("<SheetsViewer")
    const viewer = readFileSync("components/settings/sheets-viewer.tsx", "utf8")
    expect(viewer).not.toContain("Hoja anterior") // sin botones de lado a lado: se pasa de hoja con el scroll vertical
    expect(viewer).not.toContain("Hoja siguiente")
    expect(viewer).toContain("overflow-y-auto") // scroll vertical
    expect(viewer).toContain("no-scrollbar") // sin barra de desplazamiento
    expect(viewer).toContain("snap-y") // las hojas se asientan al terminar el scroll
    expect(viewer).toContain("whileInView") // cada hoja entra con motion
    expect(viewer).toContain("max-w-4xl") // hojas grandes
    expect(viewer).toContain("data-sheet") // la hoja actual es la más cercana al centro
    expect(viewer).toContain("Hoja {at} de {pages}")
    const page = readFileSync("components/settings/pdf-page.tsx", "utf8")
    expect(page).toContain('import("pdfjs-dist")')
    expect(page).toContain("rounded-4xl") // esquinas muy redondeadas
    expect(page).toContain("drawImage") // se dibuja fuera de pantalla y se copia de una vez: sin parpadeo
    expect(page).toContain("width / base.width") // ajustada al ANCHO (la hoja se ve de cerca y se hace scroll para el resto)
    const dl = readFileSync("components/settings/design-download.tsx", "utf8")
    expect(dl).toContain("<DownloadButton")
    expect(dl).toContain("designPreviewClient(cv, undefined, true)")
    const c = readFileSync("components/settings/cv-design-settings.tsx", "utf8")
    expect(c).toContain("<DesignStudio />")
    expect(c).toContain("<DesignDownload />")
  })
  it("la vista previa trae el Word del mismo diseño solo si se pide (el botón «Descargar»); la vista en vivo no lo genera", async () => {
    const live = await (await POST(req({ action: "preview", design: { font: "Georgia" } }))).json()
    expect(live.docx).toBeUndefined()
    const r = await (await POST(req({ action: "preview", design: { font: "Georgia" }, files: true }))).json()
    expect(r.pdfName).toMatch(/\.pdf$/)
    expect(r.docxName).toMatch(/\.docx$/)
    expect(Buffer.from(r.docx, "base64").subarray(0, 2).toString()).toBe("PK") // un .docx es un zip
  }, 120_000)
  it("las seis opciones de márgenes (de 1,3 a 2,5 cm) cumplen el formato ATS, incluida la regla de márgenes", async () => {
    const { DESIGN_OPTIONS } = await import("@/lib/ats/design")
    expect(DESIGN_OPTIONS.marginMm).toEqual([13, 15, 17.5, 20, 22.5, 25])
    for (const marginMm of DESIGN_OPTIONS.marginMm) {
      const doc = buildAtsDoc(SAMPLE_CV)
      const r = await renderPdfFit(doc, { ...DEFAULT_DESIGN, marginMm })
      const rep = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
      expect(rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id), `${marginMm} mm`).toEqual([])
    }
  }, 240_000)
  it("el encabezado centrado: PDF y Word lo centran, el cuerpo sigue a la izquierda y ninguna regla falla", async () => {
    const { renderAtsHtml } = await import("@/lib/ats/html")
    const doc = buildAtsDoc(SAMPLE_CV)
    expect(renderAtsHtml(doc, { ...DEFAULT_DESIGN, headerAlign: "center" })).toContain(".top { text-align: center; }")
    expect(renderAtsHtml(doc, DEFAULT_DESIGN)).not.toContain("text-align: center")
    const r = await renderPdfFit(doc, { ...DEFAULT_DESIGN, headerAlign: "center" })
    const rep = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    expect(rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)).toEqual([])
    const docx = await renderAtsDocx(doc, { ...DEFAULT_DESIGN, headerAlign: "center" })
    const rep2 = await verifyAtsFile({ file: docx, fileName: atsFileName(doc, "docx"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    expect(rep2.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)).toEqual([])
  }, 240_000)
  it("centrado: nombre, titular, contacto y títulos de sección se centran en PDF y Word; párrafos, puestos y viñetas siguen a la izquierda; ninguna regla falla", async () => {
    const { renderAtsHtml } = await import("@/lib/ats/html")
    const doc = buildAtsDoc(SAMPLE_CV)
    const d = { ...DEFAULT_DESIGN, headerAlign: "center" as const }
    const html = renderAtsHtml(doc, d)
    expect(html).toContain(".top { text-align: center; }")
    expect(html).toContain("h2 { text-align: center; }")
    expect(html).not.toContain("section { text-align")
    expect(renderAtsHtml(doc, DEFAULT_DESIGN)).not.toContain("text-align: center")
    const r = await renderPdfFit(doc, d)
    const a = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    const b = await verifyAtsFile({ file: await renderAtsDocx(doc, d), fileName: atsFileName(doc, "docx"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    for (const rep of [a, b]) expect(rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)).toEqual([])
  }, 240_000)
  it("títulos en mayúsculas: también el nombre del CV, pero el archivo se llama con el nombre tal como lo escribió la persona", async () => {
    const up = buildAtsDoc(SAMPLE_CV, { headings: "upper" })
    expect(up.name).toBe("JORDAN ELLIS")
    expect(up.sections[0].title).toBe(up.sections[0].title.toUpperCase())
    expect(atsFileName(up, "pdf")).toMatch(/^Jordan-Ellis-/)
    expect(buildAtsDoc(SAMPLE_CV).name).toBe("Jordan Ellis")
    const d = { ...DEFAULT_DESIGN, headings: "upper" as const }
    const r = await renderPdfFit(up, d)
    const rep = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(up, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(up) })
    expect(rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)).toEqual([])
  }, 240_000)
  it("sangría de las viñetas: «al borde» pega la viñeta al margen en PDF y Word, y ninguna regla falla", async () => {
    const { renderAtsHtml } = await import("@/lib/ats/html")
    const doc = buildAtsDoc(SAMPLE_CV)
    const d = { ...DEFAULT_DESIGN, bulletIndent: "flush" as const }
    expect(renderAtsHtml(doc, d)).toContain(".bullet { padding-left: 3.5mm; text-indent: -3.5mm; }")
    expect(renderAtsHtml(doc, DEFAULT_DESIGN)).toContain(".bullet { padding-left: 5mm; text-indent: -3.5mm; }")
    const r = await renderPdfFit(doc, d)
    const a = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    const b = await verifyAtsFile({ file: await renderAtsDocx(doc, d), fileName: atsFileName(doc, "docx"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    for (const rep of [a, b]) expect(rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)).toEqual([])
  }, 240_000)
  it("cargos de una misma empresa agrupados: la empresa una vez y los cargos sangrados; solo se agrupan los consecutivos con el mismo nombre", async () => {
    const { renderAtsHtml } = await import("@/lib/ats/html")
    const flat = buildAtsDoc(SAMPLE_CV)
    const grouped = buildAtsDoc(SAMPLE_CV, { groupRoles: true })
    const heads = (d: typeof flat) => d.sections.find((s) => s.key === "experience")!.blocks.flatMap((b) => (b.kind === "entry" ? [b.head] : []))
    expect(heads(flat).filter((h) => h.includes("Harbor Mobility"))).toHaveLength(2)
    const g = heads(grouped)
    expect(g.filter((h) => h.startsWith("Harbor Mobility"))).toHaveLength(1)
    expect(g.length).toBe(heads(flat).length + 1) // una línea de empresa más; los demás cargos siguen cada uno con su empresa
    const html = renderAtsHtml(grouped, { ...DEFAULT_DESIGN, groupRoles: "on" })
    expect(html).toContain('<div class="in">')
    expect(renderAtsHtml(flat, DEFAULT_DESIGN)).not.toContain('<div class="in">')
    const d = { ...DEFAULT_DESIGN, groupRoles: "on" as const }
    const r = await renderPdfFit(grouped, d)
    const a = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(grouped, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(grouped) })
    const b = await verifyAtsFile({ file: await renderAtsDocx(grouped, d), fileName: atsFileName(grouped, "docx"), cv: SAMPLE_CV, expectedText: atsToText(grouped) })
    // Agrupar rompe a propósito la regla ATS-E1 («Cargo — Empresa | fechas» en cada puesto): es lo único que falla, y por eso el ajuste lo advierte.
    for (const rep of [a, b]) expect(rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)).toEqual(["ATS-E1"])
    const flatRep = await verifyAtsFile({ file: (await renderPdfFit(flat, DEFAULT_DESIGN)).pdf, fileName: atsFileName(flat, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(flat) })
    expect(a.percent).toBeLessThan(flatRep.percent)
  }, 240_000)
  it("línea vertical gris de los cargos agrupados: es un trazo del PDF y un borde del Word que no cambia el texto, pero el gris cuesta puntos de formato (ATS-T4)", async () => {
    const { renderAtsHtml } = await import("@/lib/ats/html")
    const doc = buildAtsDoc(SAMPLE_CV, { groupRoles: true })
    const off = { ...DEFAULT_DESIGN, groupRoles: "on" as const }
    const on = { ...off, roleLine: "on" as const }
    expect(renderAtsHtml(doc, on)).toContain("border-left: 0.5pt solid #ccc") // fina y gris claro
    expect(renderAtsHtml(doc, on)).toContain('<svg class="dot"') // un punto (círculo SVG) al inicio de cada cargo
    expect(renderAtsHtml(doc, off)).not.toContain("border-left")
    const pdfOff = await renderPdfFit(doc, off)
    const pdfOn = await renderPdfFit(doc, on)
    const exOn = await extractFile(pdfOn.pdf)
    expect(exOn.imageCount).toBe(0)
    expect(exOn.lines.map((l) => l.text).join("\n")).toBe((await extractFile(pdfOff.pdf)).lines.map((l) => l.text).join("\n")) // el mismo texto, en el mismo orden
    const a = await verifyAtsFile({ file: pdfOn.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    const base = await verifyAtsFile({ file: pdfOff.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    const w = await verifyAtsFile({ file: await renderAtsDocx(doc, on), fileName: atsFileName(doc, "docx"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    // El gris (#ccc) de la línea y el punto incumple ATS-T4 («texto negro sobre fondo blanco, sin colores»): cuesta algunos puntos de formato y el ajuste lo advierte.
    expect(a.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id).sort()).toEqual(["ATS-E1", "ATS-T4"])
    expect(a.percent).toBeLessThan(base.percent)
    expect(w.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)).toContain("ATS-E1")
  }, 240_000)
  it("estilos del punto de los cargos (punto, anillo, anillo con centro, rombo): todos con un hueco en la línea y sin más reglas fallidas que ATS-E1 y ATS-T4", async () => {
    const { DESIGN_OPTIONS } = await import("@/lib/ats/design")
    expect(DESIGN_OPTIONS.roleDot).toEqual(["filled", "ring", "target", "diamond"])
    const doc = buildAtsDoc(SAMPLE_CV, { groupRoles: true })
    for (const roleDot of DESIGN_OPTIONS.roleDot) {
      const r = await renderPdfFit(doc, { ...DEFAULT_DESIGN, groupRoles: "on", roleLine: "on", roleDot })
      const rep = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
      expect(rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id).sort(), roleDot).toEqual(["ATS-E1", "ATS-T4"])
    }
  }, 300_000)
  it("pantalla de resultado ATS: panel izquierdo con lo esencial, vista previa en vivo y pestañas entre el CV optimizado y el original", async () => {
    const studio = readFileSync("components/ats/ats-result-studio.tsx", "utf8")
    expect(studio).not.toContain("DesignControls") // los ajustes de diseño viven solo en Ajustes (Juan, 3-dic-2026)
    expect(studio).toContain("<SheetsViewer") // el mismo visor de hojas
    expect(studio).toContain("CV optimizado (ATS)")
    expect(studio).toContain("CV original")
    expect(studio).toContain("renderDocClient(")
    expect(studio).toContain("md:w-96")
    expect(readFileSync("components/ats/ats-screen.tsx", "utf8")).toContain("<AtsResultStudio")
    // El servidor dibuja tu CV con el diseño ACTUAL, sin tocarlo: «original» = el CV tal cual; «optimizado» = con el resumen de la generación.
    const cv = { header: { fullName: "Ana Zapata", location: "Lima" }, experience: [{ company: "Acme", role: "Analista", startDate: "Mar 2020", bullets: ["Redujo el tiempo de los reportes."] }], education: [], skills: [], languages: [] }
    const design = { font: "Georgia", bodyPt: 11, titleSize: "large" }
    const plain = await (await POST(req({ action: "render-doc", cv, plain: true, summary: "Resumen de la IA que no debe salir", design }))).json()
    const opt = await (await POST(req({ action: "render-doc", cv, summary: "Resumen de la IA que sí sale", design, files: true }))).json()
    const text = async (j: { pdf: string }) => (await extractFile(Buffer.from(j.pdf, "base64"))).lines.map((l) => l.text).join("\n")
    expect(await text(plain)).not.toContain("Resumen de la IA")
    expect(await text(opt)).toContain("Resumen de la IA que sí sale")
    expect((await extractFile(Buffer.from(opt.pdf, "base64"))).fonts).toEqual(["georgia"]) // el diseño elegido, tal cual
    expect(plain.docx).toBeUndefined()
    expect(Buffer.from(opt.docx, "base64").subarray(0, 2).toString()).toBe("PK")
    expect(opt.layout).toMatchObject({ compacted: false })
  }, 240_000)
  it("«Seminegrita»: los títulos usan peso 600 (en Baskerville sale la fuente SemiBold real) y el verificador no falla", async () => {
    const { renderAtsHtml } = await import("@/lib/ats/html")
    const doc = buildAtsDoc(SAMPLE_CV)
    expect(renderAtsHtml(doc, { ...DEFAULT_DESIGN, titleWeight: "semibold" })).toContain("font-weight: 600")
    expect(renderAtsHtml(doc, DEFAULT_DESIGN)).not.toContain("font-weight: 600")
    const r = await renderPdfFit(doc, { ...DEFAULT_DESIGN, font: "Baskerville", titleWeight: "semibold" })
    expect(Buffer.from(r.pdf).toString("latin1")).toMatch(/Baskerville-SemiBold/)
    const rep = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
    expect(rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id)).toEqual([])
  }, 240_000)
  it("tamaños de texto (de 9 a 12 pt) y de títulos (pequeños, normales, grandes): los títulos siempre se reconocen y solo el texto por debajo de 10 pt incumple una regla (ATS-T2)", async () => {
    const { DESIGN_OPTIONS } = await import("@/lib/ats/design")
    expect(DESIGN_OPTIONS.bodyPt).toEqual([9, 9.5, 10, 10.5, 11, 12])
    expect(DESIGN_OPTIONS.titleSize).toEqual(["small", "normal", "large"])
    const fails = async (d: typeof DEFAULT_DESIGN) => {
      const doc = buildAtsDoc(SAMPLE_CV)
      const r = await renderPdfFit(doc, d)
      const rep = await verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) })
      return rep.rules.filter((q) => q.status === "fail" && q.id !== "ATS-F6").map((q) => q.id) // el CV de ejemplo es largo a propósito: la guía de 2 páginas (F6) no cuenta aquí
    }
    for (const titleSize of DESIGN_OPTIONS.titleSize) expect(await fails({ ...DEFAULT_DESIGN, titleSize }), `títulos ${titleSize}`).toEqual([])
    for (const bodyPt of [9, 9.5] as const) expect(await fails({ ...DEFAULT_DESIGN, bodyPt, titleSize: "small" }), `${bodyPt} pt`).toEqual(["ATS-T2"]) // fuera de 10–12 pt
  }, 240_000)
  it("las cinco fuentes del sistema (todas con serifas) cumplen el formato ATS (PDF y Word); las de Pangram Pangram se prueban en ats-local-fonts", async () => {
    const { DESIGN_OPTIONS } = await import("@/lib/ats/design")
    const system = DESIGN_OPTIONS.font.filter((f) => !f.startsWith("PP "))
    expect(system).toEqual(["Times New Roman", "Georgia", "Palatino", "Baskerville", "Charter"]) // solo fuentes con serifas
    for (const font of system) {
      const d = { ...DEFAULT_DESIGN, font }
      const doc = buildAtsDoc(SAMPLE_CV)
      const r = await renderPdfFit(doc, d)
      const docx = await renderAtsDocx(doc, d)
      const reps = await Promise.all([
        verifyAtsFile({ file: r.pdf, fileName: atsFileName(doc, "pdf"), cv: SAMPLE_CV, expectedText: atsToText(doc) }),
        verifyAtsFile({ file: docx, fileName: atsFileName(doc, "docx"), cv: SAMPLE_CV, expectedText: atsToText(doc) }),
      ])
      expect(combineReports(reps).percent, font).toBeGreaterThanOrEqual(90)
    }
  }, 300_000)
})
