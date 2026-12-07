// Experimento (7-dic-2026): ¿se puede adjuntar un archivo y marcar una casilla en el formulario real de Bold (Recruitee) desde código?
// WebKit de Playwright, sin ventana. Archivo FALSO de prueba, sin datos de nadie. Se BLOQUEA toda petición que no sea GET (POST, PUT, PATCH, DELETE):
// no se sube nada a los servidores de Bold y no se envía nada. El código corre en el mundo de la página, no como script de extensión.
import { webkit } from "playwright"

const PAGE_URL = "https://jobs.bold.co/o/product-manager-ai-bold-assistant/c/new"
const browser = await webkit.launch({ headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
const blocked = []
await page.route("**/*", (route) => {
  const m = route.request().method()
  if (m !== "GET" && m !== "HEAD" && m !== "OPTIONS") {
    blocked.push(`${m} ${new URL(route.request().url()).host}`)
    return route.abort()
  }
  return route.continue()
})
const out = []
try {
  await page.goto(PAGE_URL, { waitUntil: "domcontentloaded", timeout: 30000 })
  await page.waitForSelector('input[type="file"]', { state: "attached", timeout: 25000 })
  await page.waitForTimeout(4000)

  // 1) Adjuntar: construir un File, asignarlo al input y avisar con los eventos que un usuario provocaría.
  const attach = await page.evaluate(async () => {
    const input = document.querySelector('input[type="file"]')
    const bytes = new TextEncoder().encode("%PDF-1.4\n% archivo de prueba, sin datos de nadie\n%%EOF\n")
    const file = new File([bytes], "prueba-cv.pdf", { type: "application/pdf" })
    const dt = new DataTransfer()
    dt.items.add(file)
    input.files = dt.files
    input.dispatchEvent(new Event("input", { bubbles: true }))
    input.dispatchEvent(new Event("change", { bubbles: true }))
    await new Promise((r) => setTimeout(r, 2500))
    const text = (document.body.innerText || "").replace(/\s+/g, " ")
    return {
      archivosEnElInput: input.files.length,
      nombre: input.files[0]?.name ?? null,
      laPaginaMuestraElNombre: text.includes("prueba-cv.pdf"),
      avisosVisibles: Array.from(document.querySelectorAll('[role="alert"]')).map((e) => (e.textContent || "").trim()).filter(Boolean).slice(0, 3),
    }
  })
  out.push("ADJUNTAR: " + JSON.stringify(attach))

  // 2) Marcar la casilla de autorización de datos (obligatoria) con un clic, como lo haría una persona.
  const check = await page.evaluate(async () => {
    const box = document.querySelector('input[name="candidate.agreements.0.consent"]')
    if (!box) return "no encontré la casilla"
    const antes = box.checked
    box.click()
    await new Promise((r) => setTimeout(r, 1200))
    const despues = box.checked
    return { antes, despues, tipo: box.type, ariaChecked: box.getAttribute("aria-checked") }
  })
  out.push("CASILLA:   " + JSON.stringify(check))
  out.push("peticiones de envío bloqueadas: " + JSON.stringify(blocked))
} catch (e) {
  out.push("FALLÓ: " + String(e.message).split("\n")[0])
} finally {
  await browser.close()
}
console.log(out.join("\n"))
