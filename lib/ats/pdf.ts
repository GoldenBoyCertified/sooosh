import { chromium, type Browser } from "playwright"
import { getDocumentProxy } from "unpdf"
import { PdfError } from "@/lib/pdf/render"
import { DEFAULT_DESIGN, type AtsDesign } from "./design"
import { renderAtsHtml } from "./html"
import { LOCAL_FONTS, localFontCss } from "./local-fonts"
import type { AtsDoc } from "./model"

/** PDF (A4 o Carta, según el diseño) del CV ATS con el Chromium local de Playwright, sin red. Devuelve el archivo y su número de páginas (regla ATS-F6: ≤ 2; no se encoge nada para «caber»). */
export async function renderAtsPdf(doc: AtsDoc, design: AtsDesign = DEFAULT_DESIGN, shared?: Browser): Promise<{ pdf: Buffer; pages: number }> {
  if (shared) return renderOn(shared, doc, design)
  return withPdfBrowser((b) => renderOn(b, doc, design))
}

/** Abre el Chromium local UNA vez para varios PDF (la vista previa de todos los diseños): arrancarlo cuesta más que dibujar cada hoja. */
export async function withPdfBrowser<T>(fn: (browser: Browser) => Promise<T>): Promise<T> {
  let browser: Browser
  try {
    browser = await chromium.launch()
  } catch {
    throw new PdfError("no_browser", "No se encontró el navegador local para crear el PDF. Instálalo con: pnpm exec playwright install chromium")
  }
  try {
    return await fn(browser)
  } finally {
    await browser.close()
  }
}

/**
 * Un Chromium que se queda abierto entre peticiones para la vista previa EN VIVO (Juan, 2-dic-2026): arrancarlo cuesta ~100 ms y la vista previa pide una hoja nueva cada vez que se toca un ajuste. Se cierra solo tras 60 s sin uso
 * y se vuelve a abrir si se cae. Medido (hoja de ejemplo, Mac local): ~175 ms con el navegador recién abierto y ~70 ms con el navegador ya abierto.
 */
let warm: Promise<Browser> | null = null
let warmTimer: ReturnType<typeof setTimeout> | undefined
export async function withWarmBrowser<T>(fn: (browser: Browser) => Promise<T>): Promise<T> {
  clearTimeout(warmTimer)
  if (!warm) {
    warm = chromium.launch().then((b) => {
      b.on("disconnected", () => {
        warm = null
      })
      return b
    })
    warm.catch(() => {
      warm = null
    })
  }
  let browser: Browser
  try {
    browser = await warm
  } catch {
    throw new PdfError("no_browser", "No se encontró el navegador local para crear el PDF. Instálalo con: pnpm exec playwright install chromium")
  }
  try {
    return await fn(browser)
  } finally {
    warmTimer = setTimeout(() => {
      const w = warm
      warm = null
      void w?.then((b) => b.close()).catch(() => {})
    }, 60_000)
    warmTimer.unref?.()
  }
}

async function renderOn(browser: Browser, doc: AtsDoc, design: AtsDesign): Promise<{ pdf: Buffer; pages: number }> {
  const page = await browser.newPage()
  try {
    await page.route("**/*", (route) => (route.request().url().startsWith("data:") ? route.continue() : route.abort()))
    const face = localFontCss(design.font)
    // Una fuente de `fonts/` se incrusta en el HTML; si sus archivos no están, se usa Times New Roman (para no generar un PDF con una fuente que el verificador no reconoce).
    const effective = LOCAL_FONTS[design.font] && !face ? { ...design, font: "Times New Roman" as const } : design
    const html = renderAtsHtml(doc, effective)
    await page.setContent(face ? html.replace("</head>", `<style>${face}</style></head>`) : html, { waitUntil: "load", timeout: 15_000 })
    await page.emulateMedia({ media: "print" })
    // Con estructura (tagged) y marcadores (outline) a partir de los títulos: mejor orden de lectura y accesibilidad. El pie «Página X de Y» (10 pt, el mínimo de las reglas ATS) va dentro del margen inferior.
    const footer = doc.lang === "en" ? 'Page <span class="pageNumber"></span> of <span class="totalPages"></span>' : 'Página <span class="pageNumber"></span> de <span class="totalPages"></span>'
    const pdf = await page.pdf({
      format: design.paper === "Letter" ? "Letter" : "A4",
      printBackground: false,
      preferCSSPageSize: true,
      tagged: true,
      outline: true,
      ...(design.footer === "pages" ? { displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: `<div style="width:100%;text-align:center;font-family:${design.font},sans-serif;font-size:10pt;color:#000">${footer}</div>` } : {}),
    })
    const pages = (await getDocumentProxy(new Uint8Array(pdf))).numPages
    return { pdf, pages }
  } catch {
    throw new PdfError("render_failed", "No se pudo generar el PDF. Inténtalo de nuevo.")
  } finally {
    await page.close()
  }
}
