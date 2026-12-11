/**
 * Pruebas del PANEL DE REVISIÓN (Fase 3) en Chromium real: cada acción como la haría una persona (clics reales, escribir, Enter, Escape)
 * y los límites de seguridad del envío. Toda petición que no sea de lectura se aborta: nada se envía a ninguna empresa.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from "vitest"
import type { Page } from "playwright"
import type { CV } from "../../lib/schemas/cv"
import { buildExtension, connect, disconnect, launch, pressButton, serveFixture, servePage, panels, submits, TEST_CV, valueOf, watchSubmits, type Launched } from "./helpers"

let L: Launched
beforeAll(async () => {
  buildExtension()
  L = await launch()
})
afterAll(async () => L?.close())
afterEach(async () => {
  // Una pestaña por prueba: `pressButton` busca la pestaña por su URL y dos iguales lo confundirían.
  for (const p of L.ctx.pages()) if (!p.url().startsWith("chrome-extension") && p.url() !== "about:blank") await p.close().catch(() => {})
})
beforeEach(async () => {
  await disconnect(L.ctx) // también borra las correcciones recordadas: cada prueba empieza limpia
})

const P = "#sooosh-panel-host"
const panel = (page: Page) => page.locator(P)
const click = (page: Page, sel: string) => panel(page).locator(sel).click({ timeout: 8000 })
const state = (page: Page, key: string) => panel(page).locator(`li[data-key="${key}"]`).getAttribute("data-state")
const rowCount = (page: Page, section: string) => panel(page).locator(`[data-section="${section}"] li`).count()
const has = async (page: Page, sel: string) => (await panel(page).locator(sel).count()) > 0
const stored = (key: string) =>
  L.sw.evaluate((k) => (globalThis as unknown as { chrome: { storage: { local: { get(k: string): Promise<Record<string, unknown>> } } } }).chrome.storage.local.get(k), key)

const JUAN_CARLOS = { ...TEST_CV, header: { ...TEST_CV.header, fullName: "Juan Carlos Buitrago" } } as unknown as CV
const NAME_FORM = `<form onsubmit="event.preventDefault()"><label for="nombre">Nombre</label><input id="nombre" name="nombre"><label for="apellidos">Apellidos</label><input id="apellidos" name="apellidos"><label for="email">Email</label><input id="email" type="email" name="email"><label for="linkedin">LinkedIn Profile</label><input id="linkedin" name="linkedin"></form>`

async function openPage(name: string, html: string, opts: Parameters<typeof connect>[1] = {}) {
  await connect(L.ctx, opts)
  const page = await L.ctx.newPage()
  await watchSubmits(page)
  await page.goto(await servePage(page, name, html))
  await pressButton(L.sw, page)
  return page
}

describe("revisar lo llenado", () => {
  test("«Aceptar los seguros» confirma de una vez lo llenado con confianza alta", async () => {
    await connect(L.ctx, { withCv: true })
    const page = await L.ctx.newPage()
    await page.goto(await serveFixture(page, "forms", "greenhouse-clara"))
    await pressButton(L.sw, page)
    expect(await has(page, '[data-action="confirm-safe"]')).toBe(true)
    await click(page, '[data-action="confirm-safe"]')
    await panel(page).locator('[data-action="confirm-safe"]').waitFor({ state: "detached", timeout: 8000 }) // tras la animación; ya no queda nada seguro por aceptar
    expect(await has(page, '[data-action="confirm-safe-done"]')).toBe(true) // el botón queda como ✓ inactivo
    await click(page, '[data-action="toggle-filled"]')
    expect(await rowCount(page, "llenos")).toBeGreaterThan(5)
    expect(await panel(page).locator('[data-section="llenos"] li[data-confirmed="true"]').count()).toBe(await rowCount(page, "llenos"))
  })

  test("un dato deducido pide revisión: se acepta uno por uno y pasa a «llenados»", async () => {
    const page = await openPage("deducido", NAME_FORM, { cv: JUAN_CARLOS })
    expect(await state(page, "nombre")).toBe("lleno_revisa")
    expect(await rowCount(page, "revisar")).toBe(2) // nombre y apellidos (partidos por una regla)
    await click(page, '[data-action="confirm"][data-id="confirm:nombre"]')
    expect(await rowCount(page, "revisar")).toBe(1)
  })

  test("editar: escribe el valor en la página y lo recuerda para la próxima vez en ese sitio", async () => {
    const page = await openPage("editar", NAME_FORM, { cv: JUAN_CARLOS })
    expect(await valueOf(page, "#nombre")).toBe("Juan")
    await click(page, '[data-action="edit"][data-id="edit:nombre"]')
    const input = panel(page).locator('input[data-id="input:nombre"]')
    const box = await input.boundingBox()
    expect(box!.height).toBeGreaterThanOrEqual(44) // 44 px: más alto que el Input de shadcn (36 px)
    expect(await input.evaluate((e) => getComputedStyle(e).fontSize)).toBe("16px")
    await input.fill("Juan Carlos")
    await input.press("Enter")
    expect(await valueOf(page, "#nombre")).toBe("Juan Carlos")
    await click(page, '[data-action="toggle-filled"]') // lo que puso la persona queda en «Llenados» (plegado)
    expect(await state(page, "nombre")).toBe("lleno")
    expect(JSON.stringify(await stored("sooosh_correcciones"))).toContain("Juan Carlos")

    // La próxima vez, en el mismo sitio, se usa el valor corregido.
    await page.close()
    const again = await L.ctx.newPage()
    await watchSubmits(again)
    await again.goto(await servePage(again, "editar", NAME_FORM))
    await pressButton(L.sw, again)
    expect(await valueOf(again, "#nombre")).toBe("Juan Carlos")
    expect(await state(again, "nombre")).toBe("lleno") // usó lo que corrigió antes: ya confirmado
    expect(await panel(again).locator('li[data-key="nombre"]').getAttribute("data-confirmed")).toBe("true")
    expect(await panel(again).locator('[data-section="revisar"] li[data-key="nombre"]').count()).toBe(0)
  })

  test("editar: el panel se reduce a un campo grande del tipo del dato y dos botones, «Cancelar» y «Corregir»", async () => {
    const page = await openPage("editar-vista", NAME_FORM, { cv: JUAN_CARLOS })
    await click(page, '[data-action="edit"][data-id="edit:nombre"]')
    await panel(page).locator(".editview").waitFor({ timeout: 8000 })
    // Solo quedan la marca, el campo y el pie con los dos botones: ni grupos ni avisos.
    expect(await panel(page).locator("section").count()).toBe(0)
    expect(await panel(page).locator(".foot button").allTextContents()).toEqual(["Cancelar", "Corregir"])
    const input = panel(page).locator('input[data-id="input:nombre"]')
    // Un nombre es «solo letras»: lo que no es letra no entra.
    await input.fill("Ana 123 María-José!")
    expect(await input.inputValue()).toBe("Ana  María-José")
    await click(page, '[data-action="cancel"][data-id="cancel:nombre"]')
    await panel(page).locator("section").first().waitFor({ timeout: 8000 })
    expect(await valueOf(page, "#nombre")).toBe("Juan") // cancelar no cambia nada
    await click(page, '[data-action="edit"][data-id="edit:nombre"]')
    await panel(page).locator('input[data-id="input:nombre"]').fill("Ana María")
    await click(page, '[data-action="save"][data-id="save:nombre"]')
    expect(await valueOf(page, "#nombre")).toBe("Ana María")
  })

  test("archivo: en vez de editar el nombre, se suelta o se elige otro y «Corregir» lo adjunta", async () => {
    await connect(L.ctx, { withCv: true })
    const page = await L.ctx.newPage()
    await page.goto(await serveFixture(page, "local", "recruitee-bold"))
    await pressButton(L.sw, page)
    const row = panel(page).locator('li[data-state="lleno"], li[data-state="lleno_revisa"]').filter({ hasText: /^CV/ })
    await panel(page).locator('[data-action="toggle-filled"]').click({ timeout: 8000 })
    const key = await row.first().getAttribute("data-key")
    await click(page, `[data-action="edit"][data-id="edit:${key}"]`)
    await panel(page).locator(".drop").waitFor({ timeout: 8000 })
    expect(await panel(page).locator('input[type="text"]').count()).toBe(0) // no hay campo de texto con el nombre
    expect(await panel(page).locator('[data-action="save"]').isDisabled()).toBe(true) // sin archivo elegido no se puede corregir
    const f = panel(page).locator(`input[data-id="file:${key}"]`)
    await f.setInputFiles({ name: "malo.txt", mimeType: "text/plain", buffer: Buffer.from("x") })
    expect(await panel(page).locator(".drop").getAttribute("aria-invalid")).toBe("true") // formato no admitido
    await f.setInputFiles({ name: "nuevo-cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 prueba") })
    expect(await panel(page).locator(".dmsg").textContent()).toBe("nuevo-cv.pdf")
    await click(page, `[data-action="save"][data-id="save:${key}"]`)
    expect(await page.evaluate(() => (document.querySelector("input[type=file]") as HTMLInputElement).files?.[0]?.name)).toBe("nuevo-cv.pdf")
  })

  test("salario: con la expectativa activada se llena la cifra de Bold (moneda COP confirmada por el «COP» pegado al campo) y queda «Revisa»; sin ella no se toca", async () => {
    // Sin expectativa: sigue siendo un dato sensible que no se llena.
    await connect(L.ctx, { withCv: true })
    const sin = await L.ctx.newPage()
    await sin.goto(await serveFixture(sin, "local", "recruitee-bold"))
    await pressButton(L.sw, sin)
    expect(await sin.evaluate(() => (document.querySelector('input[type=number]') as HTMLInputElement).value)).toBe("")
    await sin.close()

    await connect(L.ctx, { withCv: true, salary: { amount: 8_000_000, min: 7_000_000, max: 9_000_000, currency: "COP", period: "monthly", basis: "net" } })
    const page = await L.ctx.newPage()
    await page.goto(await serveFixture(page, "local", "recruitee-bold"))
    await pressButton(L.sw, page)
    expect(await page.evaluate(() => (document.querySelector('input[type=number]') as HTMLInputElement).value)).toBe("8000000")
    const row = panel(page).locator('[data-section="revisar"] li').filter({ hasText: "expectativa salarial" })
    expect(await row.count()).toBe(1)
    expect(await row.textContent()).toContain("COP mensual neto") // dice qué no pudo confirmar
  })

  test("salario: si la moneda del formulario no coincide con la de la persona, no se llena y se dice por qué", async () => {
    await connect(L.ctx, { withCv: true, salary: { amount: 2000, currency: "USD", period: "monthly", basis: "net" } })
    const page = await L.ctx.newPage()
    await page.goto(await serveFixture(page, "local", "recruitee-bold"))
    await pressButton(L.sw, page)
    expect(await page.evaluate(() => (document.querySelector('input[type=number]') as HTMLInputElement).value)).toBe("")
    const row = panel(page).locator('[data-section="faltan"] li').filter({ hasText: "expectativa salarial" })
    expect(await row.textContent()).toContain("COP")
  })

  test("escribir en lo que falta: un campo sin dato se llena desde el panel", async () => {
    const page = await openPage("escribir", `<form onsubmit="event.preventDefault()"><label for="web">Website</label><input id="web" name="website"><label for="e">Email</label><input id="e" type="email" name="email"></form>`, { cv: { ...TEST_CV, header: { ...TEST_CV.header, links: [] } } as unknown as CV })
    expect(await state(page, "web")).toBe("sin_dato")
    await click(page, '[data-action="edit"][data-id="edit:web"]')
    await panel(page).locator('input[data-id="input:web"]').fill("https://mi-sitio.example.com")
    await click(page, '[data-action="save"][data-id="save:web"]')
    expect(await valueOf(page, "#web")).toBe("https://mi-sitio.example.com")
  })
})

describe("aceptar casillas", () => {
  test("«Aceptar» marca la casilla que la persona eligió y «Deshacer» la desmarca; las demás no se tocan", async () => {
    await connect(L.ctx, { withCv: true })
    const page = await L.ctx.newPage()
    await page.goto(await serveFixture(page, "local", "recruitee-bold"))
    await pressButton(L.sw, page)
    expect(await rowCount(page, "aceptar")).toBe(3)
    const key = await panel(page).locator('[data-section="aceptar"] li').first().getAttribute("data-key")
    await click(page, '[data-action="toggle-consents"]')
    await click(page, `[data-action="accept"][data-id="accept:${key}"]`)
    expect(await page.evaluate(() => document.querySelectorAll("input[type=checkbox]:checked").length)).toBe(1)
    expect(await rowCount(page, "aceptadas")).toBe(1)
    expect(await rowCount(page, "aceptar")).toBe(2)
    await click(page, '[data-action="toggle-aceptadas"]')
    await click(page, `[data-action="undo"][data-id="undo:${key}"]`)
    expect(await page.evaluate(() => document.querySelectorAll("input[type=checkbox]:checked").length)).toBe(0)
  })

  test("«Aceptar todas» acepta las 3 tras animar el botón, que queda como ✓ inactivo", async () => {
    await connect(L.ctx, { withCv: true })
    const page = await L.ctx.newPage()
    await page.goto(await serveFixture(page, "local", "recruitee-bold"))
    await pressButton(L.sw, page)
    await click(page, '[data-action="accept-all"]')
    await panel(page).locator('[data-section="aceptar"]').waitFor({ state: "detached", timeout: 8000 })
    expect(await page.evaluate(() => document.querySelectorAll("input[type=checkbox]:checked").length)).toBe(3)
    expect(await rowCount(page, "aceptadas")).toBe(3)
    expect(await panel(page).locator('[data-action="accepted-done"]').isDisabled()).toBe(true)
  })

  test("si la persona ya las marcó y vuelve a abrir el panel, no se las pide otra vez: salen como aceptadas", async () => {
    await connect(L.ctx, { withCv: true })
    const page = await L.ctx.newPage()
    await page.goto(await serveFixture(page, "local", "recruitee-bold"))
    await pressButton(L.sw, page)
    await click(page, '[data-action="accept-all"]')
    await panel(page).locator('[data-section="aceptar"]').waitFor({ state: "detached", timeout: 8000 })
    await click(page, '[data-action="close"]')
    await page.locator(P).waitFor({ state: "detached", timeout: 8000 })
    await pressButton(L.sw, page) // segunda vez en la misma página
    expect(await rowCount(page, "aceptar")).toBe(0)
    expect(await rowCount(page, "aceptadas")).toBe(3)
    expect(await has(page, '[data-action="accept-all"]')).toBe(false)
    expect(await page.evaluate(() => document.querySelectorAll("input[type=checkbox]:checked").length)).toBe(3) // y siguen marcadas
  })

  test("con la preferencia «autoAccept» las acepta todas, las lista, y lo sensible sigue sin tocarse", async () => {
    await connect(L.ctx, { withCv: true, prefs: { autoAccept: true } })
    const page = await L.ctx.newPage()
    await page.goto(await serveFixture(page, "local", "recruitee-bold"))
    const summary = await pressButton(L.sw, page)
    expect(await page.evaluate(() => document.querySelectorAll("input[type=checkbox]:checked").length)).toBe(3)
    expect(summary.lines.some((l) => l.startsWith("Casillas aceptadas:"))).toBe(false) // ya las muestra su sección: no se repiten en el resumen
    expect(await rowCount(page, "aceptadas")).toBe(3)
    expect(await valueOf(page, "input[type=number]")).toBe("") // la expectativa salarial no se toca
  })
})

const LONG_FORM = (extra = "") => `<form onsubmit="event.preventDefault()"><label for="name">Nombre completo</label><input id="name" name="name" autocomplete="name"><label for="email">Email</label><input id="email" type="email" name="email">${extra}<div style="height:3000px"></div><button type="submit" id="enviar">Enviar</button></form>`

describe("ir al botón de enviar", () => {
  test("baja la página hasta el botón, lo enfoca y NO envía", async () => {
    const page = await openPage("ir-al-boton", LONG_FORM())
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
    await click(page, '[data-action="go-submit"]')
    await page.waitForFunction(() => document.activeElement?.id === "enviar" && window.scrollY > 500, null, { timeout: 8000 })
    expect(await submits(page)).toBe(0)
  })
})

describe("enviar: solo si la persona lo activó y solo con su clic", () => {
  test("sin la preferencia, el botón «Enviar» no existe (el de «Ir al botón» sí)", async () => {
    const page = await openPage("sin-enviar", LONG_FORM())
    expect(await has(page, '[data-action="send"]')).toBe(false)
    expect(await has(page, '[data-action="go-submit"]')).toBe(true)
  })

  test("con la preferencia: pide confirmación y, con un clic REAL, pulsa el botón de la página una vez", async () => {
    const page = await openPage("con-enviar", LONG_FORM(), { prefs: { showSend: true } })
    expect(await submits(page)).toBe(0)
    await click(page, '[data-action="send"]')
    expect(await submits(page)).toBe(0) // el primer clic solo pide confirmación
    await click(page, '[data-action="send-confirm"]')
    expect(await submits(page)).toBe(1)
  })

  test("un clic que NO viene de una persona (un script de la página) no envía", async () => {
    const page = await openPage("clic-falso", LONG_FORM(), { prefs: { showSend: true } })
    await click(page, '[data-action="send"]')
    // La página (o cualquier script) intenta pulsar «Sí, enviar» por programa: `isTrusted` es false.
    await page.evaluate(() => (document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelector('[data-action="send-confirm"]') as HTMLElement).click())
    expect(await submits(page)).toBe(0)
    expect(await panel(page).locator(".note").allTextContents()).toContain("El clic no vino de una persona.")
  })

  test("si falta algo obligatorio, «Enviar» queda desactivado y dice qué falta", async () => {
    const page = await openPage("falta-algo", LONG_FORM(`<label for="t">Teléfono *</label><input id="t" type="tel" name="phone" required>`), {
      prefs: { showSend: true },
      cv: { ...TEST_CV, header: { ...TEST_CV.header, phone: "3001234567", location: "Narnia" } } as unknown as CV,
    })
    expect(await panel(page).locator('[data-action="send"]').isDisabled()).toBe(true)
    expect(await panel(page).locator(".warn").first().textContent()).toContain("Teléfono")
  })

  test("avisa del captcha y de los pasos intermedios, sin tocarlos", async () => {
    const conCaptcha = await openPage("captcha", LONG_FORM(`<div class="g-recaptcha" data-sitekey="x" style="width:300px;height:80px"></div>`), { prefs: { showSend: true } })
    expect((await panel(conCaptcha).locator(".note").allTextContents()).join(" ")).toContain("Captcha")
    // El enlace lleva hasta el captcha (lo resalta con el anillo) y no lo toca.
    await click(conCaptcha, '[data-action="go-captcha"]')
    await panel(conCaptcha).locator(".ring").waitFor({ timeout: 8000 })
    const invisible = await openPage("captcha-invisible", LONG_FORM(`<div class="grecaptcha-badge" data-sitekey="x" style="position:fixed;right:0;bottom:0;width:256px;height:60px"></div>`), { prefs: { showSend: true } })
    expect(await has(invisible, '[data-action="go-captcha"]')).toBe(false) // una insignia fija no lleva a ninguna parte: no se ofrece el enlace
    expect((await panel(invisible).locator(".note").allTextContents()).join(" ")).toContain("invisible")
    const porPasos = await openPage("pasos", `<form><label for="n">Nombre completo</label><input id="n" name="name" autocomplete="name"><button type="button">Continuar</button></form>`, { prefs: { showSend: true } })
    expect(await has(porPasos, '[data-action="send"]')).toBe(false)
    expect((await panel(porPasos).locator(".note").allTextContents()).join(" ")).toContain("Continuar")
  })
})

describe("accesibilidad y uso del panel", () => {
  test("cada botón de acción dice sobre qué campo actúa, y la región tiene nombre", async () => {
    const page = await openPage("a11y", NAME_FORM, { cv: JUAN_CARLOS })
    expect(await panel(page).locator('[role="region"]').getAttribute("aria-label")).toBe("Sooosh: resumen del formulario")
    expect(await panel(page).locator('[data-action="confirm"][data-id="confirm:nombre"]').getAttribute("aria-label")).toContain("Nombre")
    expect(await panel(page).locator('[data-action="edit"][data-id="edit:nombre"]').getAttribute("aria-label")).toContain("Nombre")
  })

  test("se maneja con el teclado: Tab llega a los botones y Escape cierra", async () => {
    const page = await openPage("teclado", NAME_FORM, { cv: JUAN_CARLOS })
    await panel(page).locator('[data-action="confirm"][data-id="confirm:nombre"]').focus()
    await page.keyboard.press("Enter")
    expect(await rowCount(page, "revisar")).toBe(1)
    await panel(page).locator('[data-action="edit"][data-id="edit:apellidos"]').focus()
    await page.keyboard.press("Enter")
    await page.keyboard.press("Escape") // cancela la edición, no cierra el panel
    expect(await has(page, '[role="region"]')).toBe(true)
    await panel(page).locator('[data-action="confirm"][data-id="confirm:apellidos"]').focus()
    await page.keyboard.press("Escape")
    await page.locator(P).waitFor({ state: "detached", timeout: 8000 }) // sale con su animación (200 ms) y luego se quita
  })

  test("microinteracciones: lo que sale deja un fantasma inerte que se retira solo, y lo que entra se anima", async () => {
    const page = await openPage("fx", NAME_FORM, { cv: JUAN_CARLOS })
    // Aceptar un campo lo saca de «Para revisar»: durante la salida hay un fantasma sin atributos de datos, y después ya no queda.
    await click(page, '[data-action="confirm"][data-id="confirm:nombre"]')
    expect(await rowCount(page, "revisar")).toBe(1) // el fantasma no cuenta como fila
    await page.waitForFunction(() => document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelectorAll(".ghost").length === 0, undefined, { timeout: 8000 })
  })

  test("al pasar el cursor por un campo del panel se resalta en la página", async () => {
    const page = await openPage("resalta", NAME_FORM, { cv: JUAN_CARLOS })
    await panel(page).locator('li[data-key="nombre"] .lbl').hover()
    const ring = await panel(page).locator(".ring").boundingBox()
    expect(ring?.width ?? 0).toBeGreaterThan(20)
  })

  test("lo que cuenta la página nunca se inserta como HTML en el panel", async () => {
    const page = await openPage("sin-html", `<form onsubmit="event.preventDefault()"><label for="x">Nombre completo <img src=x onerror="window.__xss=1"><b>negrita</b></label><input id="x" name="name" autocomplete="name"></form>`, { cv: JUAN_CARLOS })
    // (El `onerror` de la etiqueta lo ejecuta la propia página, no el panel: lo que importa es que el panel no tenga esos nodos.)
    expect(await panel(page).locator("b, img").count()).toBe(0)
  })
  // ---- Fase 6: lo difícil, decidido con pruebas
  test("un formulario dentro de un marco de otro sitio: no se llena ahí, pero se ofrece abrirlo en su pestaña", async () => {
    await connect(L.ctx, { cv: JUAN_CARLOS })
    const page = await L.ctx.newPage()
    await page.route("https://jobs.lever.co/**", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>marco</title><form><input name=email></form>" }))
    await page.goto(await servePage(page, "con-marco", '<h1>Trabaja con nosotros</h1><iframe src="https://jobs.lever.co/acme/1/apply" title="Postulación"></iframe>'))
    await pressButton(L.sw, page)
    expect(await panel(page).locator(".note").first().textContent()).toContain("dentro de otro marco")
    const link = panel(page).locator("a.lnk")
    expect(await link.getAttribute("href")).toBe("https://jobs.lever.co/acme/1/apply")
    expect(await link.getAttribute("target")).toBe("_blank")
    expect(await link.getAttribute("rel")).toBe("noopener noreferrer")
  })

  test("formulario por pasos: se pulsa el botón en cada paso y cada vez se llenan solo los campos de ese paso", async () => {
    await connect(L.ctx, { cv: JUAN_CARLOS })
    const page = await L.ctx.newPage()
    const step1 = `<label for="nombre">Nombre</label><input id="nombre" name="nombre"><label for="apellidos">Apellidos</label><input id="apellidos" name="apellidos"><label for="email">Email</label><input id="email" type="email" name="email"><button type="button" id="next">Siguiente</button>`
    const step2 = `<label for="linkedin">LinkedIn Profile</label><input id="linkedin" name="linkedin"><label for="ciudad">Ciudad</label><input id="ciudad" name="city" autocomplete="address-level2"><label for="mail2">Email</label><input id="mail2" type="email" name="email2" autocomplete="email">`
    await page.goto(await servePage(page, "pasos", `<form onsubmit="event.preventDefault()" id="f">${step1}</form><script>document.getElementById("next").onclick=()=>{document.getElementById("f").innerHTML=${JSON.stringify(step2)}}</script>`))
    await pressButton(L.sw, page)
    expect(await valueOf(page, "#nombre")).toBe("Juan")
    await page.click("#next")
    await page.waitForSelector("#linkedin")
    expect(await valueOf(page, "#linkedin")).toBe("")
    // La página mostró campos nuevos: el panel lo avisa solo (sin volver al botón de la barra) y «Leer de nuevo» los llena.
    await panel(page).locator(".note", { hasText: "campos nuevos" }).waitFor({ timeout: 10_000 })
    await click(page, '[data-action="rescan"]')
    await page.waitForFunction(() => (document.getElementById("linkedin") as HTMLInputElement | null)?.value !== "", undefined, { timeout: 30_000 })
    expect(await valueOf(page, "#linkedin")).not.toBe("")
    expect(await panel(page).locator(".note", { hasText: "campos nuevos" }).count()).toBe(0) // tras releer, el aviso se va
    expect(await panels(page)).toBe(1) // un solo panel: el segundo paso lo reemplaza
  })
  test("el CV que se adjunta se puede descargar desde el panel, para ver exactamente cuál se sube", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">Nombre</label><input id="n" name="nombre"><label for="e">Email</label><input id="e" type="email" name="email"><label for="r">Resume/CV</label><input id="r" type="file" name="resume"></form>`
    const page = await openPage("descarga-cv", form, { withCv: true })
    await click(page, '[data-action="toggle-filled"]')
    expect(await has(page, '[data-action="download"]')).toBe(true)
    const [dl] = await Promise.all([page.waitForEvent("download"), click(page, '[data-action="download"]')])
    expect(dl.suggestedFilename()).toBe("cv-prueba.pdf")
    const path = await dl.path()
    expect((await import("node:fs")).readFileSync(path, "utf8").startsWith("%PDF")).toBe(true)
  })
  test("sin CV conectado y con un campo de archivo, el panel avisa que no se adjuntará ninguno", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">Nombre</label><input id="n" name="nombre"><label for="e">Email</label><input id="e" type="email" name="email"><label for="r">Resume/CV</label><input id="r" type="file" name="resume"></form>`
    const sin = await openPage("sin-cv", form, {})
    expect(await panel(sin).locator(".note", { hasText: "No hay un CV conectado" }).count()).toBe(1)
    await sin.close()
    const con = await openPage("con-cv", form, { withCv: true })
    expect(await panel(con).locator(".note", { hasText: "No hay un CV conectado" }).count()).toBe(0)
  })
  test("se puede reducir el panel a una píldora que no tapa la página y volver a expandirlo", async () => {
    const page = await openPage("reducir", NAME_FORM, { cv: JUAN_CARLOS })
    const full = await panel(page).locator(".p").boundingBox()
    await click(page, '[data-action="collapse"]')
    await panel(page).locator(".p.mini").waitFor({ timeout: 8000 })
    expect(await panel(page).locator(".p .p").count()).toBe(1) // durante la transición, el contenido viejo queda como una capa que se desvanece...
    await page.waitForTimeout(700)
    expect(await panel(page).locator(".p .p").count()).toBe(0) // ...y después se retira sin dejar restos
    expect(await panel(page).locator(".p").count()).toBe(1)
    const mini = await panel(page).locator(".p.mini").boundingBox()
    expect(Math.round(mini!.width)).toBe(Math.round(full!.width)) // la versión reducida conserva el ancho de la completa
    expect(mini!.height).toBeLessThan(80)
    expect(mini!.height).toBeLessThan(full!.height / 4)
    expect(await panel(page).locator(".mini .mt").textContent()).toMatch(/Llené/)
    expect(await panel(page).locator(".mini .cnt").count()).toBe(1) // hay cosas por revisar: lo dice el contador
    // Sigue funcionando: el formulario es el mismo y se puede cerrar o expandir.
    await click(page, '[data-action="expand"]')
    await panel(page).locator(".p:not(.mini)").waitFor({ timeout: 8000 })
    expect(await has(page, '[data-action="collapse"]')).toBe(true)
    await click(page, '[data-action="collapse"]')
    await click(page, '.mini [data-action="close"]')
    await page.locator(P).waitFor({ state: "detached", timeout: 8000 })
  })
  test("una pregunta de salario sin expectativa conectada lo avisa; con ella, se llena con el formato del campo", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">Nombre</label><input id="n" name="nombre"><label for="e">Email</label><input id="e" type="email" name="email"><label for="s">¿Cuál es tu expectativa salarial mensual?</label><input id="s" name="salario" placeholder="6.000.000,00"><span>COP</span></form>`
    const sin = await openPage("salario-sin", form, {})
    expect(await panel(sin).locator(".note", { hasText: "no tengo tu expectativa" }).count()).toBe(1)
    expect(await valueOf(sin, "#s")).toBe("")
    await sin.close()
    const con = await openPage("salario-con", form, { salary: { amount: 6000000, currency: "COP", period: "monthly", basis: "net" } })
    expect(await panel(con).locator(".note", { hasText: "no tengo tu expectativa" }).count()).toBe(0)
    expect(await valueOf(con, "#s")).toBe("6.000.000,00") // el formato sale del ejemplo del campo
  })
  test("un desplegable que la página elige sola al escribir el teléfono sale como lleno, no como «te falta»", async () => {
    // Imita el «Country» de Greenhouse: al recibir un teléfono internacional, la página muestra el país elegido (el input del desplegable sigue vacío).
    const form = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label id="cl" for="country">Country</label><div class="select__control"><div class="select__value-container"><div id="shown"></div><div class="select__input-container"><input id="country" role="combobox" aria-haspopup="true" aria-expanded="false" type="text" aria-labelledby="cl"></div></div></div><label for="p">Phone</label><input id="p" type="tel" name="phone"></form><script>document.getElementById("p").addEventListener("input",()=>{const v=document.getElementById("p").value;document.getElementById("shown").innerHTML=v.startsWith("+57")?'<div class="select__single-value">+57</div>':""})</script>`
    const page = await openPage("pais-solo", form, { cv: JUAN_CARLOS })
    await page.waitForFunction(() => document.getElementById("shown")?.textContent === "+57", undefined, { timeout: 15_000 })
    expect(await panel(page).locator('li[data-state="manual"]').count()).toBe(0) // ya no aparece en «Te faltan»
    await click(page, '[data-action="toggle-filled"]')
    expect(await panel(page).locator('li[data-key="country"]').getAttribute("data-state")).toMatch(/^lleno/)
  })
  test("la moneda de una expectativa salarial se elige en un desplegable personalizado (como el «Currency» de Clara)", async () => {
    // Imita un react-select: al escribir filtra las opciones; al pulsar una, la muestra como valor elegido.
    const form = `<form onsubmit="event.preventDefault()"><label for="m">Please share your monthly salary expectation</label><input id="m" name="m"><label id="cl" for="cur">Currency</label><div class="select__control"><div class="select__value-container"><div id="shown"></div><div class="select__input-container"><input id="cur" role="combobox" aria-haspopup="true" aria-expanded="false" aria-controls="menu" type="text" aria-labelledby="cl"></div></div></div><div id="menu" role="listbox"></div></form><script>
const OPTS=["USD - US Dollar","COP - Colombian Peso","MXN - Mexican Peso","BRL - Brazilian Real"];
const input=document.getElementById("cur"),menu=document.getElementById("menu"),shown=document.getElementById("shown");
input.addEventListener("input",()=>{const q=input.value.toLowerCase();menu.innerHTML="";if(!q)return;OPTS.filter(o=>o.toLowerCase().includes(q)).forEach(o=>{const d=document.createElement("div");d.setAttribute("role","option");d.textContent=o;d.addEventListener("click",()=>{shown.innerHTML='<div class="select__single-value">'+o+'</div>';input.value="";menu.innerHTML=""});menu.append(d)})});
</script>`
    const page = await openPage("moneda", form, { salary: { amount: 6000000, currency: "COP", period: "monthly", basis: "net" } })
    await page.waitForFunction(() => document.getElementById("shown")?.textContent?.includes("COP"), undefined, { timeout: 20_000 })
    expect(await page.evaluate(() => (document.getElementById("cur") as HTMLInputElement).value)).toBe("") // no queda texto suelto
    expect(await panel(page).locator('li[data-key="cur"]').getAttribute("data-state")).toBe("lleno_revisa") // la moneda siempre pide confirmación (sale en «Para revisar»)
  })

  test("si el desplegable no registra la moneda, no se deja nada escrito y queda para la persona", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="m">Monthly salary expectation</label><input id="m" name="m"><label id="cl" for="cur">Currency</label><div class="select__control"><div class="select__value-container"><div id="shown"></div><div class="select__input-container"><input id="cur" role="combobox" aria-haspopup="true" aria-expanded="false" type="text" aria-labelledby="cl"></div></div></div></form>`
    const page = await openPage("moneda-sin-opciones", form, { salary: { amount: 6000000, currency: "COP", period: "monthly", basis: "net" } })
    expect(await page.evaluate(() => (document.getElementById("cur") as HTMLInputElement).value)).toBe("")
    expect(await panel(page).locator('li[data-key="cur"]').getAttribute("data-state")).toBe("manual")
  })
  test("nivel de inglés: en un select nativo elige la opción que corresponde a tu nivel y pide confirmación", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label for="en">English Level</label><select id="en" name="en"><option value="">Select...</option><option>Basic</option><option>Intermediate</option><option>Advanced</option><option>Fluent</option></select></form>`
    const page = await openPage("ingles-select", form, { prefs: { englishLevel: "C1" } })
    expect(await page.evaluate(() => (document.getElementById("en") as HTMLSelectElement).value)).toBe("Advanced")
    expect(await panel(page).locator('li[data-key="en"]').getAttribute("data-state")).toBe("lleno_revisa")
  })

  test("nivel de inglés: sin nivel definido avisa; con una lista sin escala clara, no elige", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label for="en">English Level</label><select id="en" name="en"><option value="">Select...</option><option>Yes</option><option>No</option><option>Maybe</option></select></form>`
    const sin = await openPage("ingles-sin", form, {})
    expect(await sin.evaluate(() => (document.getElementById("en") as HTMLSelectElement).value)).toBe("")
    expect(await panel(sin).locator('li[data-key="en"]').getAttribute("data-state")).toBe("sin_dato")
    await sin.close()
    const raro = await openPage("ingles-raro", form, { prefs: { englishLevel: "B2" } })
    expect(await raro.evaluate(() => (document.getElementById("en") as HTMLSelectElement).value)).toBe("") // no hay una escala: la elige la persona
  })

  test("nivel de inglés: en un desplegable personalizado abre el menú y elige la opción que corresponde", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label id="cl" for="eng">English Level</label><div class="select__control"><div class="select__value-container"><div id="shown"></div><div class="select__input-container"><input id="eng" role="combobox" aria-haspopup="true" aria-expanded="false" type="text" aria-labelledby="cl"></div></div></div><div id="menu" role="listbox"></div></form><script>
const OPTS=["Basic","Intermediate","Advanced","Native or bilingual"];
const control=document.querySelector(".select__control"),menu=document.getElementById("menu"),shown=document.getElementById("shown");
control.addEventListener("click",()=>{menu.innerHTML="";OPTS.forEach(o=>{const d=document.createElement("div");d.setAttribute("role","option");d.id="react-select-eng-option-"+o;d.textContent=o;d.addEventListener("click",(e)=>{e.stopPropagation();shown.innerHTML='<div class="select__single-value">'+o+'</div>';menu.innerHTML=""});menu.append(d)})});
</script>`
    const page = await openPage("ingles-combo", form, { prefs: { englishLevel: "B2" } })
    await page.waitForFunction(() => document.getElementById("shown")?.textContent === "Intermediate", undefined, { timeout: 20_000 })
    expect(await panel(page).locator('li[data-key="eng"]').getAttribute("data-state")).toBe("lleno_revisa")
  })
  // ---- elegir entre las opciones de un campo desde el panel (en vez de un campo de texto)
  const SEL = (extra = "") => `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label for="en">English Level</label><select id="en" name="en" ${extra}><option value="">Select...</option><option>Basic</option><option>Intermediate</option><option>Advanced</option><option>Fluent</option></select></form>`

  test("un select sin valor se resuelve con una lista de opciones (radios), no con un campo de texto", async () => {
    const page = await openPage("elegir-select", SEL(), {}) // sin nivel definido: queda en «Te faltan»
    expect(await has(page, '[data-action="choose"]')).toBe(true)
    expect(await has(page, '[data-action="edit"][data-id="edit:en"]')).toBe(false) // el lápiz de texto no existe en este campo
    await click(page, '[data-action="choose"]')
    expect(await panel(page).locator('input[type="radio"]').count()).toBe(4) // «Select…» no cuenta como opción
    expect(await panel(page).locator('input[type="text"].big').count()).toBe(0)
    await panel(page).locator('input[data-id="option:Advanced"]').check()
    await click(page, '[data-action="choose-save"]')
    await expect.poll(() => page.evaluate(() => (document.getElementById("en") as HTMLSelectElement).value)).toBe("Advanced")
    expect(await panel(page).locator('li[data-key="en"]').count()).toBeGreaterThan(0)
  })

  test("un select múltiple se resuelve con casillas y admite varias opciones", async () => {
    const page = await openPage("elegir-multiple", SEL("multiple"), {})
    await click(page, '[data-action="choose"]')
    expect(await panel(page).locator('input[type="checkbox"]').count()).toBe(4)
    await panel(page).locator('input[data-id="option:Basic"]').check()
    await panel(page).locator('input[data-id="option:Fluent"]').check()
    await click(page, '[data-action="choose-save"]')
    await expect.poll(() => page.evaluate(() => Array.from((document.getElementById("en") as HTMLSelectElement).selectedOptions).map((o) => o.text).join("|"))).toBe("Basic|Fluent")
  })

  test("un desplegable personalizado: abre el menú, lista sus opciones y elige la que la persona marca", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label id="cl" for="eng">English Level</label><div class="select__control"><div class="select__value-container"><div id="shown"></div><div class="select__input-container"><input id="eng" role="combobox" aria-haspopup="true" aria-expanded="false" type="text" aria-labelledby="cl"></div></div></div><div id="menu" role="listbox"></div></form><script>
const OPTS=["A1 Beginner","B1 Intermediate","C1 Advanced"];
const control=document.querySelector(".select__control"),menu=document.getElementById("menu"),shown=document.getElementById("shown");
control.addEventListener("click",()=>{menu.innerHTML="";OPTS.forEach(o=>{const d=document.createElement("div");d.setAttribute("role","option");d.textContent=o;d.addEventListener("click",(e)=>{e.stopPropagation();shown.innerHTML='<div class="select__single-value">'+o+'</div>';menu.innerHTML=""});menu.append(d)})});
document.getElementById("eng").addEventListener("keydown",(e)=>{if(e.key==="Escape")menu.innerHTML=""});
</script>`
    const page = await openPage("elegir-combo", form, {}) // sin nivel: queda para la persona
    await click(page, '[data-action="choose"]')
    await panel(page).locator('input[data-id="option:B1 Intermediate"]').waitFor({ timeout: 8000 })
    expect(await panel(page).locator('input[type="radio"]').count()).toBe(3)
    await panel(page).locator('input[data-id="option:B1 Intermediate"]').check()
    await click(page, '[data-action="choose-save"]')
    await page.waitForFunction(() => document.getElementById("shown")?.textContent === "B1 Intermediate", undefined, { timeout: 15_000 })
  })

  test("si las opciones de un desplegable no se pueden leer, no hay campo de texto: se avisa y se lleva al campo", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label id="cl" for="eng">English Level</label><div class="select__control"><div class="select__value-container"><div class="select__input-container"><input id="eng" role="combobox" aria-haspopup="true" aria-expanded="false" type="text" aria-labelledby="cl"></div></div></div></form>`
    const page = await openPage("elegir-sin-opciones", form, {})
    await click(page, '[data-action="choose"]')
    await panel(page).locator(".note", { hasText: "No pude leer las opciones" }).waitFor({ timeout: 10_000 })
    expect(await panel(page).locator("input.big").count()).toBe(0) // nunca un campo de texto para escribir una opción
    expect(await panel(page).locator('input[type="radio"]').count()).toBe(0)
  })

  test("los campos de texto siguen con su lápiz y su campo de texto", async () => {
    const page = await openPage("texto-sigue", NAME_FORM, { cv: JUAN_CARLOS })
    expect(await has(page, '[data-action="edit"][data-id="edit:nombre"]')).toBe(true)
    expect(await has(page, '[data-action="choose"]')).toBe(false)
  })
  test("un archivo que la página sube y reemplaza por su propio widget (Greenhouse) cuenta como adjunto, no como «te falta»", async () => {
    // La página, al recibir el archivo, vacía el input y muestra el nombre en un widget propio; además reemplaza el input por otro.
    const form = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><div id="box"><label for="r">Resume/CV</label><input id="r" type="file" name="resume"></div><div id="uploaded"></div></form><script>
window.__uploads=0;
document.getElementById("r").addEventListener("change",(e)=>{const f=e.target.files[0];if(!f)return;window.__uploads++;document.getElementById("uploaded").textContent=f.name;document.getElementById("box").innerHTML=""})
</script>`
    const page = await openPage("archivo-reemplazado", form, { withCv: true })
    expect(await page.evaluate(() => (window as unknown as { __uploads: number }).__uploads)).toBe(1) // se subió UNA vez: no se reintenta
    expect(await panel(page).locator('li[data-key="r"]').getAttribute("data-state")).toBe("lleno")
    expect(await has(page, '[data-section="faltan"] li[data-key="r"]')).toBe(false)
  })
  test("el GitHub de Ajustes llena los campos de GitHub (enlace o solo el usuario) cuando «Your resume» no trae uno", async () => {
    const form = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label for="g">Github profile</label><input id="g" name="github"></form>`
    const SIN_GITHUB = { ...TEST_CV, header: { ...TEST_CV.header, links: TEST_CV.header.links.filter((l) => !/github/i.test(l.url)) } } as unknown as CV // el perfil de prueba trae un GitHub; este no
    const url = await openPage("github-ajustes", form, { cv: SIN_GITHUB, prefs: { github: "https://github.com/juan-b" } })
    expect(await valueOf(url, "#g")).toBe("https://github.com/juan-b")
    await url.close()
    const user = `<form onsubmit="event.preventDefault()"><label for="n">First Name</label><input id="n" name="first_name"><label for="g">What is your GitHub username?</label><input id="g" name="github"></form>`
    const handle = await openPage("github-usuario", user, { cv: SIN_GITHUB, prefs: { github: "https://github.com/juan-b" } })
    expect(await valueOf(handle, "#g")).toBe("juan-b")
    await handle.close()
    const ninguno = await openPage("github-ninguno", form, { cv: SIN_GITHUB })
    expect(await valueOf(ninguno, "#g")).toBe("") // sin nada en Ajustes ni en «Your resume»: se deja a la persona
    await ninguno.close()
    // Si «Your resume» sí trae uno, manda ese (lo de Ajustes solo completa lo que falta).
    const resume = await openPage("github-resume", form, { prefs: { github: "https://github.com/juan-b" } })
    expect(await valueOf(resume, "#g")).toBe("https://github.com/ana-prueba")
  })
})
