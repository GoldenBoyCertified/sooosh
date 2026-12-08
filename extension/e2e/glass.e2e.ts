/**
 * Vidrio líquido del panel (prototipo) en Chromium real: la captura de la pestaña llega al shader, el scroll mueve la imagen,
 * el panel no sale en su propia foto y, con «reducir movimiento» o sin captura, queda el vidrio simple.
 * (El aspecto lo juzga Juan; aquí se comprueban datos: estado, píxeles y visibilidad.)
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest"
import type { Page } from "playwright"
import { buildExtension, connect, disconnect, launch, pressButton, servePage, type Launched } from "./helpers"

let L: Launched
beforeAll(async () => {
  buildExtension()
  L = await launch()
})
afterAll(async () => L?.close())
afterEach(async () => {
  for (const p of L.ctx.pages()) if (!p.url().startsWith("chrome-extension") && p.url() !== "about:blank") await p.close().catch(() => {})
})
beforeEach(async () => disconnect(L.ctx))

// Bandas de 40 px rojo / verde / azul que se repiten, y una página alta para poder hacer scroll.
const PAGE = `<style>html,body{margin:0}body{height:4000px;background:repeating-linear-gradient(to bottom,#ff0000 0 40px,#00ff00 40px 80px,#0000ff 80px 120px)}</style><form onsubmit="event.preventDefault()"><label for="e" style="background:#fff">Email</label><input id="e" type="email" name="email"></form>`

const glassState = (page: Page) => page.evaluate(() => document.getElementById("sooosh-panel-host")?.shadowRoot?.querySelector(".p")?.getAttribute("data-glass") ?? null)
const waitState = (page: Page, s: string) =>
  page.waitForFunction((x) => document.getElementById("sooosh-panel-host")?.shadowRoot?.querySelector(".p")?.getAttribute("data-glass") === x, s, { timeout: 20_000 })

/** Colores (r,g,b) de la columna central del lienzo del vidrio, de arriba abajo, en `n` puntos. */
const column = (page: Page, n = 12) =>
  page.evaluate((count) => {
    const cv = document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelector("canvas.glass") as HTMLCanvasElement
    const c2 = document.createElement("canvas")
    c2.width = cv.width
    c2.height = cv.height
    const x = c2.getContext("2d")!
    x.drawImage(cv, 0, 0)
    const out: number[][] = []
    for (let i = 0; i < count; i++) {
      const d = x.getImageData(Math.floor(cv.width / 2), Math.floor(((i + 0.5) / count) * cv.height), 1, 1).data
      out.push([d[0], d[1], d[2]])
    }
    return out
  }, n)
const spread = (px: number[][]) => Math.max(...px.map((p) => Math.max(...p))) - Math.min(...px.map((p) => Math.min(...p)))

async function open(name: string) {
  await connect(L.ctx)
  const page = await L.ctx.newPage()
  await page.goto(await servePage(page, name, PAGE))
  await pressButton(L.sw, page)
  return page
}

describe("vidrio líquido", () => {
  test("la captura de la pestaña llega al shader: el vidrio muestra las bandas de la página (borrosas y teñidas)", async () => {
    const page = await open("vidrio-1")
    await waitState(page, "webgl")
    const px = await column(page)
    expect(spread(px)).toBeGreaterThan(40) // si el shader no recibiera la imagen, todo el panel sería de un solo color
    const reds = px.filter(([r, g, b]) => r > g + 15 && r > b + 15).length
    const greens = px.filter(([r, g, b]) => g > r + 15 && g > b + 15).length
    expect(reds + greens).toBeGreaterThan(1) // hay tonos de más de una banda
  })

  test("el panel no sale en su propia foto y queda visible después de capturar", async () => {
    const page = await open("vidrio-2")
    await waitState(page, "webgl")
    await page.waitForTimeout(800)
    expect(await page.evaluate(() => document.getElementById("sooosh-panel-host")!.style.visibility)).toBe("")
  })

  test("al hacer scroll la imagen del vidrio se mueve con la página y luego se vuelve a capturar", async () => {
    const page = await open("vidrio-3")
    await waitState(page, "webgl")
    await page.waitForTimeout(900)
    const antes = await column(page)
    await page.evaluate(() => window.scrollTo(0, 40)) // una banda
    await page.waitForTimeout(120) // antes de la nueva captura: solo se desplaza la textura
    const durante = await column(page)
    expect(JSON.stringify(durante)).not.toBe(JSON.stringify(antes))
    await page.waitForTimeout(1800) // nueva captura
    expect(await glassState(page)).toBe("webgl")
    expect(await page.evaluate(() => document.getElementById("sooosh-panel-host")!.style.visibility)).toBe("")
    expect(spread(await column(page))).toBeGreaterThan(40)
  })

  test("con «reducir movimiento» queda el vidrio simple, sin lienzo visible", async () => {
    await connect(L.ctx)
    const page = await L.ctx.newPage()
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto(await servePage(page, "vidrio-4", PAGE))
    await pressButton(L.sw, page)
    await waitState(page, "flat")
    expect(await page.evaluate(() => getComputedStyle(document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelector("canvas.glass")!).display)).toBe("none")
  })

  test("si la captura falla (sin permiso), vuelve al vidrio simple y el panel sigue funcionando", async () => {
    await connect(L.ctx)
    // Simula que el navegador niega la captura, en el servicio de fondo (que es quien la pide).
    await L.sw.evaluate(() => {
      const c = (globalThis as unknown as { chrome: { tabs: { captureVisibleTab: unknown } } }).chrome
      ;(globalThis as unknown as { __orig?: unknown }).__orig = c.tabs.captureVisibleTab
      c.tabs.captureVisibleTab = () => Promise.reject(new Error("sin permiso"))
    })
    try {
      const page = await L.ctx.newPage()
      await page.goto(await servePage(page, "vidrio-5", PAGE))
      await pressButton(L.sw, page)
      await waitState(page, "flat")
      expect(await page.locator("#sooosh-panel-host").locator('[data-action="close"]').count()).toBe(1)
    } finally {
      await L.sw.evaluate(() => {
        const g = globalThis as unknown as { chrome: { tabs: { captureVisibleTab: unknown } }; __orig?: unknown }
        g.chrome.tabs.captureVisibleTab = g.__orig
      })
    }
  })
})
