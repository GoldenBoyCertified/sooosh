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
    expect(DESIGN_PRESETS.length).toBeGreaterThanOrEqual(6)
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
  it("la sección los muestra como botones de opción, marca el de siempre y ofrece «Personalizado»", () => {
    const html = renderToStaticMarkup(<CvDesignSettings />)
    expect(html.match(/role="radio"/g)!.length).toBeGreaterThanOrEqual(DESIGN_PRESETS.length + 1)
    expect(html).toContain("Por defecto")
    expect(html).toContain("Personalizado")
    for (const p of DESIGN_PRESETS) expect(html).toContain(p.name)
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
  it("la pantalla dibuja la hoja con PDF.js en vectorial, al doble de la resolución, y deja navegar entre hojas", () => {
    const s = readFileSync("components/settings/cv-preview.tsx", "utf8")
    expect(s).toContain('import("pdfjs-dist")')
    expect(s).toContain("Math.max(2, window.devicePixelRatio")
    expect(s).toContain("Hoja anterior")
    expect(s).toContain("Hoja siguiente")
    expect(s).toContain("CV de ejemplo")
    expect(readFileSync("components/settings/cv-design-settings.tsx", "utf8")).toContain("<CvPreview />")
  })
})
