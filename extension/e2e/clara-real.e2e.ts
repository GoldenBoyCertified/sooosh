/**
 * Clara (Greenhouse), página REAL (solo con `REALES=1`; con red, y toda petición que no sea de lectura se aborta: nada se envía).
 * Comprueba lo que solo se ve en una página viva: el país que la propia página elige al escribir el teléfono, y la moneda del salario en su desplegable react-select.
 */
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import { buildExtension, connect, launch, pressButton, TEST_CV, watchSubmits, submits, type Launched } from "./helpers"

let L: Launched
beforeAll(async () => {
  buildExtension()
  L = await launch()
}, 120_000)
afterAll(async () => L?.close())

describe.skipIf(!process.env.REALES)("Clara real (REALES=1)", () => {
  test("el país lo elige la página; la moneda se elige en su desplegable y pide confirmación", async () => {
    await connect(L.ctx, { cv: TEST_CV, withCv: true, salary: { amount: 6000000, currency: "COP", period: "monthly", basis: "gross" } })
    const page = await L.ctx.newPage()
    await watchSubmits(page)
    await page.goto("https://job-boards.greenhouse.io/clara/jobs/5219624007", { waitUntil: "domcontentloaded", timeout: 45_000 })
    await page.waitForSelector("#first_name", { timeout: 40_000 })
    await pressButton(L.sw, page)
    const shown = await page.evaluate(() => Array.from(document.querySelectorAll('[class*="single-value"]')).map((e) => e.textContent))
    expect(shown).toContain("+57") // el país que eligió la página al escribir el teléfono
    expect(shown).toContain("COP") // la moneda elegida por la extensión
    const states = await page.evaluate(() => Object.fromEntries(Array.from(document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelectorAll("li[data-key]")).map((l) => [l.getAttribute("data-key"), l.getAttribute("data-state")])))
    expect(states["country"]).toMatch(/^lleno/)
    expect(Object.values(states)).not.toContain("manual") // nada queda «llénalo tú» por ser un desplegable
    expect(await submits(page)).toBe(0)
  }, 180_000)
})
