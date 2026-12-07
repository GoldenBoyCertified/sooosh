// Experimento de la Fase 0: ¿el Chromium de Playwright carga una extensión MV3 SIN ventana y funciona sobre un formulario real?
// Excepción de CLAUDE.md («Navegador de pruebas», 5-dic-2026): Chromium de Playwright, perfil temporal aislado, como script (no por el MCP).
// No envía nada: solo abre el formulario público de Greenhouse, deja que la extensión de prueba escriba valores de PRUEBA y lee el resultado.
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const here = path.dirname(fileURLToPath(import.meta.url))
const ext = path.join(here, "..", "spike")
const profile = await mkdtemp(path.join(os.tmpdir(), "sooosh-spike-"))
const URL = "https://job-boards.greenhouse.io/clara/jobs/5265722007"

/** Desde el mundo de la PÁGINA (lo que una extensión no ve): valor del DOM y estado de React de cada campo. */
const readState = (page) =>
  page.evaluate(() => {
    const read = (id) => {
      const el = document.getElementById(id)
      if (!el) return "sin campo"
      const key = Object.keys(el).find((k) => k.startsWith("__reactProps"))
      const props = key ? el[key] : null
      return `dom=${JSON.stringify(el.value)} react=${props && "value" in props ? JSON.stringify(props.value) : "(no controlado)"}`
    }
    return { first_name: read("first_name"), last_name: read("last_name"), email: read("email") }
  })

let ctx
try {
  ctx = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
  })
  console.log("navegador:", ctx.browser()?.version() ?? "(contexto persistente)")
  const page = await ctx.newPage()
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 30_000 })
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-sooosh-phase1"), null, { timeout: 40_000 })
  console.log("fase 1 (tras llenar los 3 campos):", JSON.stringify(await readState(page)))
  await page.waitForTimeout(3000)
  console.log("fase 1 (+3 s sin tocar nada):     ", JSON.stringify(await readState(page)))
  await page.evaluate(() => document.documentElement.setAttribute("data-sooosh-go", "1"))
  await page.waitForFunction(() => document.documentElement.hasAttribute("data-sooosh-spike"), null, { timeout: 40_000 })
  console.log("fase 2 (tras el desplegable):     ", JSON.stringify(await readState(page)))
  const raw = await page.evaluate(() => document.documentElement.getAttribute("data-sooosh-spike"))
  console.log(JSON.stringify(JSON.parse(raw), null, 1))
} catch (e) {
  console.log("FALLÓ:", String(e.message).split("\n")[0])
} finally {
  await ctx?.close().catch(() => {})
  await rm(profile, { recursive: true, force: true })
}
