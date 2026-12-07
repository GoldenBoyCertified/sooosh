// Experimento de la Fase 0: ¿qué es el desplegable «Country» de Greenhouse y qué cambia en la página cuando se elige de verdad?
// Chromium de Playwright (excepción de CLAUDE.md, 5-dic-2026), sin ventana y sin extensión. Elige una opción con teclado real y mira el DOM. No envía nada.
import { chromium } from "playwright"

const browser = await chromium.launch({ channel: "chromium", headless: true })
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } })
try {
  await page.goto("https://job-boards.greenhouse.io/clara/jobs/5265722007", { waitUntil: "domcontentloaded", timeout: 30_000 })
  await page.waitForSelector("#country", { timeout: 20_000 })
  await page.waitForTimeout(3500)

  const info = () =>
    page.evaluate(() => {
      const c = document.getElementById("country")
      const chain = []
      let node = c.parentElement
      for (let i = 0; i < 6 && node; i++, node = node.parentElement) {
        chain.push(`${i + 1}:${String(node.className).slice(0, 40)}|${(node.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40)}`)
      }
      return { expanded: c.getAttribute("aria-expanded"), chain, phoneInputValue: document.getElementById("phone")?.value }
    })

  console.log("antes:  ", JSON.stringify(await info()))
  await page.click("#country")
  await page.keyboard.type("Colombia", { delay: 40 })
  await page.waitForTimeout(500)
  console.log("escrito:", JSON.stringify(await info()))
  await page.keyboard.press("Enter")
  await page.waitForTimeout(800)
  console.log("elegido:", JSON.stringify(await info()))
} catch (e) {
  console.log("FALLÓ:", String(e.message).split("\n")[0])
} finally {
  await browser.close()
}
