// Experimento (7-dic-2026): ¿la técnica de llenado medida en Greenhouse (setter nativo + eventos, esperando a que la página se calme) funciona también en el
// formulario real de Bold (Recruitee, otro framework)? WebKit de Playwright, sin ventana. Solo datos de PRUEBA; NO se envía nada.
// Límite: el código corre en el mundo de la página, no como script de contenido de una extensión (en Greenhouse eso ya se comprobó que funciona igual).
import { webkit } from "playwright"

const URL = "https://jobs.bold.co/o/product-manager-ai-bold-assistant/c/new"
const browser = await webkit.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const out = []
try {
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 30000 })
  await page.waitForSelector('input[autocomplete="name"]', { timeout: 25000 })
  await page.waitForTimeout(4000) // la página se calma antes de llenar (regla medida en Greenhouse)

  const state = () =>
    page.evaluate(() => {
      const pick = (sel) => {
        const el = document.querySelector(sel)
        if (!el) return "sin campo"
        const key = Object.keys(el).find((k) => k.startsWith("__reactProps"))
        const props = key ? el[key] : null
        return { dom: el.value, react: props && "value" in props ? props.value : "(no controlado)", invalid: el.getAttribute("aria-invalid") }
      }
      return { nombre: pick('input[autocomplete="name"]'), correo: pick('input[autocomplete="email"]'), telefono: pick('input[autocomplete="tel"]') }
    })

  out.push("antes:        " + JSON.stringify(await state()))
  await page.evaluate(() => {
    const setNative = (el, value) => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, value)
      el.dispatchEvent(new Event("input", { bubbles: true }))
      el.dispatchEvent(new Event("change", { bubbles: true }))
    }
    for (const [sel, v] of [['input[autocomplete="name"]', "Prueba Nombre"], ['input[autocomplete="email"]', "prueba@example.com"], ['input[autocomplete="tel"]', "3000000000"]]) {
      const el = document.querySelector(sel)
      el.focus()
      setNative(el, v)
      el.blur()
    }
  })
  await page.waitForTimeout(1500)
  out.push("tras llenar:  " + JSON.stringify(await state()))
  await page.waitForTimeout(4000)
  out.push("+4 s:         " + JSON.stringify(await state()))
  // ¿Quedó algún aviso de error visible en los tres campos?
  const errors = await page.evaluate(() => Array.from(document.querySelectorAll('[role="alert"], [class*="error" i]')).map((e) => (e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 5))
  out.push("avisos de error visibles: " + JSON.stringify(errors))
} catch (e) {
  out.push("FALLÓ: " + String(e.message).split("\n")[0])
} finally {
  await browser.close()
}
console.log(out.join("\n"))
