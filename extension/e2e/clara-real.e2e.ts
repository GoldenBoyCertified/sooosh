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
    await connect(L.ctx, { cv: TEST_CV, withCv: true, salary: { amount: 6000000, currency: "COP", period: "monthly", basis: "gross" }, prefs: { englishLevel: "B2" } })
    const page = await L.ctx.newPage()
    await watchSubmits(page)
    await page.goto("https://job-boards.greenhouse.io/clara/jobs/5219624007", { waitUntil: "domcontentloaded", timeout: 45_000 })
    await page.waitForSelector("#first_name", { timeout: 40_000 })
    await pressButton(L.sw, page)
    const shown = await page.evaluate(() => Array.from(document.querySelectorAll('[class*="single-value"]')).map((e) => e.textContent))
    expect(shown).toContain("+57") // el país que eligió la página al escribir el teléfono
    expect(shown).toContain("COP") // la moneda elegida por la extensión
    expect(shown.some((v) => v?.startsWith("B2"))).toBe(true) // el nivel de inglés: la opción «B2 Upper-Intermediate…» de su lista
    const states = await page.evaluate(() => Object.fromEntries(Array.from(document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelectorAll("li[data-key]")).map((l) => [l.getAttribute("data-key"), l.getAttribute("data-state")])))
    expect(states["country"]).toMatch(/^lleno/)
    expect(Object.values(states)).not.toContain("manual") // nada queda «llénalo tú» por ser un desplegable
    expect(await submits(page)).toBe(0)
    await page.close() // `pressButton` busca la pestaña por su dirección: no puede haber dos iguales
  }, 180_000)

  test("«English Level» sin nivel definido: el panel lista las 6 opciones reales y elige la que se marca", async () => {
    await connect(L.ctx, { cv: TEST_CV, withCv: true })
    const page = await L.ctx.newPage()
    await watchSubmits(page)
    await page.goto("https://job-boards.greenhouse.io/clara/jobs/5219624007", { waitUntil: "domcontentloaded", timeout: 45_000 })
    await page.waitForSelector("#first_name", { timeout: 40_000 })
    await pressButton(L.sw, page)
    const panel = page.locator("#sooosh-panel-host")
    await panel.locator('li[data-state="sin_dato"] [data-action="choose"]').first().click({ timeout: 10_000 })
    await panel.locator('input[type="radio"]').first().waitFor({ timeout: 15_000 })
    expect(await panel.locator('input[type="radio"]').count()).toBe(6)
    await panel.locator('input[type="radio"]').nth(3).check() // B2
    await panel.locator('[data-action="choose-save"]').click()
    await page.waitForFunction(() => Array.from(document.querySelectorAll('[class*="single-value"]')).some((e) => e.textContent?.startsWith("B2")), undefined, { timeout: 20_000 })
    expect(await submits(page)).toBe(0)
    await page.close() // `pressButton` busca la pestaña por su dirección: no puede haber dos iguales
  }, 180_000)
})
