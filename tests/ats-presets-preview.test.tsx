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
  it("cada diseño cumple el formato ATS (PDF y Word, 90 % o más) y cabe en 2 hojas", async () => {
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
      expect(r.pages, p.id).toBeLessThanOrEqual(2)
      expect(combineReports(reps).percent, `${p.id}: ${reps.flatMap((x) => x.rules.filter((y) => y.status === "fail").map((y) => y.id)).join(",")}`).toBeGreaterThanOrEqual(90)
    }
  }, 240_000)
  it("la sección ya no lista las tarjetas: solo el botón «Vista previa» y el nombre del diseño actual", () => {
    const html = renderToStaticMarkup(<CvDesignSettings />)
    expect(html).not.toContain('role="radio"')
    expect(html).toContain("Vista previa")
    expect(html).toContain("Diseño actual: Clásico")
  })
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
  it("«Elegir diseño» es un panel inferior con un carrusel de tarjetas SIN miniaturas, y «Vista previa» es otro panel, lateral, con «Cerrar» y «Descargar»", () => {
    const pick = readFileSync("components/settings/design-picker-drawer.tsx", "utf8")
    expect(pick).toContain('swipeDirection="down"')
    expect(pick).toContain("<RadioGroupItem")
    expect(pick).toContain("<PresetText preset={p} />")
    expect(pick).toContain("overflow-x-auto")
    expect(pick).not.toContain("PdfCanvas") // las tarjetas no llevan vista previa
    const view = readFileSync("components/settings/cv-preview-drawer.tsx", "utf8")
    expect(view).toContain('swipeDirection="right"')
    expect(view).toContain("DrawerClose")
    expect(view).toContain("Cerrar")
    expect(view).toContain("<DownloadButton")
    expect(view).toContain("quality={3}")
    expect(view).toContain("preview.sample") // con el CV de ejemplo no se descarga
    const c = readFileSync("components/settings/cv-design-settings.tsx", "utf8")
    expect(c).toContain("<DesignPickerDrawer />")
    expect(c.match(/<CvPreviewDrawer \/>/g)).toHaveLength(1)
    expect(c).not.toContain("RadioGroup")
    expect(readFileSync("components/settings/pdf-canvas.tsx", "utf8")).toContain('import("pdfjs-dist")')
  })
  it("la vista previa trae también el Word del mismo diseño, con nombre, para el botón «Descargar»", async () => {
    const r = await (await POST(req({ action: "preview", design: { font: "Georgia" } }))).json()
    expect(r.pdfName).toMatch(/\.pdf$/)
    expect(r.docxName).toMatch(/\.docx$/)
    expect(Buffer.from(r.docx, "base64").subarray(0, 2).toString()).toBe("PK") // un .docx es un zip
  }, 120_000)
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
