// Experimento de la Fase 0 (7-dic-2026): ¿un panel en Shadow DOM sobrevive y es utilizable en formularios reales de Greenhouse, Lever, Ashby y Bold (Recruitee)?
// Chromium de Playwright (excepción de CLAUDE.md, 5-dic-2026), sin ventana, perfil temporal. Solo abre las páginas y mide; no llena ni envía nada.
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const ext = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "spike-panel")
const profile = await mkdtemp(path.join(os.tmpdir(), "sooosh-panel-"))
const SITES = [
  ["greenhouse", "https://job-boards.greenhouse.io/clara/jobs/5265722007"],
  ["lever", "https://jobs.lever.co/spotify/a7434f24-4a92-4771-9a5e-82d3f73da02f/apply"],
  ["ashby", "https://jobs.ashbyhq.com/ramp/34413f8d-26bf-4bbc-8ade-eb309a0e2245/application"],
  ["bold (recruitee)", "https://jobs.bold.co/o/product-manager-ai-bold-assistant/c/new"],
]
const rows = []
let ctx
try {
  ctx = await chromium.launchPersistentContext(profile, { channel: "chromium", headless: true, viewport: { width: 1280, height: 800 }, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] })
  for (const [name, url] of SITES) {
    const page = await ctx.newPage()
    const r = { name }
    try {
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 })
      await page.waitForFunction(() => document.documentElement.hasAttribute("data-sooosh-panel"), null, { timeout: 30000 })
      await page.waitForTimeout(5000) // la página termina de cargarse (y podría quitar o tapar el panel)
      const m = await page.evaluate(() => {
        const host = document.getElementById("sooosh-host")
        if (!host) return { vivo: false }
        const p = host.shadowRoot.getElementById("p")
        const cs = getComputedStyle(p)
        const b = p.getBoundingClientRect()
        return {
          vivo: host.isConnected,
          fuente: cs.fontSize,
          color: cs.color,
          fondo: cs.backgroundColor,
          visible: b.width > 0 && b.height > 0,
          dentroDeLaVentana: b.right <= innerWidth && b.bottom <= innerHeight && b.left >= 0 && b.top >= 0,
          encima: document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === host,
        }
      })
      Object.assign(r, m)
      // ¿Recibe clics? (Playwright atraviesa Shadow DOM abierto)
      await page.locator("#sooosh-host >> #b").click({ timeout: 5000 })
      r.clicRecibido = (await page.evaluate(() => document.documentElement.getAttribute("data-sooosh-clicks"))) === "1"
      // ¿Se puede escribir? (algunas páginas capturan el teclado)
      await page.locator("#sooosh-host >> #i").click({ timeout: 5000 })
      await page.keyboard.type("hola mundo", { delay: 20 })
      r.escribe = (await page.evaluate(() => document.getElementById("sooosh-host").shadowRoot.getElementById("i").value)) === "hola mundo"
      // ¿Sigue visible y encima tras desplazar la página?
      await page.mouse.wheel(0, 1500)
      await page.waitForTimeout(600)
      r.tras_scroll = await page.evaluate(() => {
        const host = document.getElementById("sooosh-host")
        const b = host.shadowRoot.getElementById("p").getBoundingClientRect()
        return b.bottom <= innerHeight && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === host
      })
    } catch (e) {
      r.error = String(e.message).split("\n")[0].slice(0, 90)
    }
    rows.push(r)
    await page.close()
  }
} catch (e) {
  rows.push({ error: String(e.message).split("\n")[0] })
} finally {
  await ctx?.close().catch(() => {})
  await rm(profile, { recursive: true, force: true })
}
for (const r of rows) console.log(JSON.stringify(r))
