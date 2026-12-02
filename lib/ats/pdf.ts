import { chromium } from "playwright"
import { getDocumentProxy } from "unpdf"
import { PdfError } from "@/lib/pdf/render"
import { DEFAULT_DESIGN, type AtsDesign } from "./design"
import { renderAtsHtml } from "./html"
import type { AtsDoc } from "./model"

/** PDF (A4 o Carta, según el diseño) del CV ATS con el Chromium local de Playwright, sin red. Devuelve el archivo y su número de páginas (regla ATS-F6: ≤ 2; no se encoge nada para «caber»). */
export async function renderAtsPdf(doc: AtsDoc, design: AtsDesign = DEFAULT_DESIGN): Promise<{ pdf: Buffer; pages: number }> {
  let browser
  try {
    browser = await chromium.launch()
  } catch {
    throw new PdfError("no_browser", "No se encontró el navegador local para crear el PDF. Instálalo con: pnpm exec playwright install chromium")
  }
  try {
    const page = await browser.newPage()
    await page.route("**/*", (route) => (route.request().url().startsWith("data:") ? route.continue() : route.abort()))
    await page.setContent(renderAtsHtml(doc, design), { waitUntil: "load", timeout: 15_000 })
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
    await browser.close()
  }
}
