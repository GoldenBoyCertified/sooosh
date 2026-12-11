/**
 * Pruebas de la extensión en Chromium real (Fase 2 de docs/PLAN-EXTENSION-FORMULARIOS.md): botón → detecta → llena → verifica → resumen.
 *   pnpm test:extension              fixtures locales (rápido, sin red)
 *   REALES=1 pnpm test:extension     además, formularios reales de Greenhouse, Lever, Ashby y Bold (con red; toda petición que no sea GET se aborta: nada se envía)
 */
import { afterAll, beforeAll, describe, expect, test } from "vitest"
import type { CV } from "../../lib/schemas/cv"
import { askApp, buildExtension, checkedCount, connect, disconnect, launch, panels, panelText, pressButton, servePage, serveFixture, submits, TEST_CV, valueOf, watchSubmits, type Launched } from "./helpers"

let L: Launched
beforeAll(async () => {
  buildExtension()
  L = await launch()
})
afterAll(async () => L?.close())

/** Abre una fixture, pulsa el botón y devuelve el resumen. */
async function run(dir: string, name: string, opts: { withCv?: boolean; cv?: CV } = { withCv: true }) {
  await connect(L.ctx, opts)
  const page = await L.ctx.newPage()
  await watchSubmits(page)
  await page.goto(await serveFixture(page, dir, name))
  const summary = await pressButton(L.sw, page)
  return { page, summary }
}

describe("la app y la extensión (Ajustes: estado, preferencias, desconectar)", () => {
  test("«status» dice si hay perfil sin entregar los datos; «prefs» cambia solo las preferencias; «disconnect» borra todo", async () => {
    await disconnect(L.ctx)
    const sin = await askApp(L.ctx, { type: "status" })
    expect(sin).toMatchObject({ type: "status", ok: true, connected: false, campos: 0 })
    // Sin conexión no hay nada que actualizar.
    expect(await askApp(L.ctx, { type: "prefs", prefs: { showSend: true, autoAccept: true } })).toMatchObject({ ok: false })
    expect(await askApp(L.ctx, { type: "profile", values: { first_name: { value: "Juan" } } })).toMatchObject({ ok: false }) // «profile» tampoco crea una conexión: solo actualiza una existente

    await connect(L.ctx, { withCv: true, prefs: { showSend: false, autoAccept: false } })
    const con = await askApp(L.ctx, { type: "status" })
    expect(con).toMatchObject({ connected: true, cv: true, prefs: { showSend: false, autoAccept: false } })
    expect(Number(con.campos)).toBeGreaterThan(3)
    expect(JSON.stringify(con)).not.toContain("example.com") // ni el correo ni ningún dato del perfil sale en la respuesta

    expect(await askApp(L.ctx, { type: "prefs", prefs: { showSend: true, autoAccept: false } })).toMatchObject({ ok: true })
    // El nivel de inglés viaja con las preferencias y «status» lo devuelve, para que Ajustes pueda comprobar que la extensión lo tiene.
    expect(await askApp(L.ctx, { type: "prefs", prefs: { showSend: true, autoAccept: false, englishLevel: "B1" } })).toMatchObject({ ok: true })
    expect(await askApp(L.ctx, { type: "status" })).toMatchObject({ prefs: { showSend: true, autoAccept: false, englishLevel: "B1" } })
    // El perfil de GitHub de Ajustes también viaja con las preferencias y se devuelve normalizado en «status».
    expect(await askApp(L.ctx, { type: "prefs", prefs: { showSend: true, autoAccept: false, englishLevel: "B1", github: "https://github.com/GoldenBoyCertified" } })).toMatchObject({ ok: true })
    expect(await askApp(L.ctx, { type: "status" })).toMatchObject({ prefs: { englishLevel: "B1", github: "https://github.com/GoldenBoyCertified" } })
    expect(await askApp(L.ctx, { type: "prefs", prefs: { showSend: true, autoAccept: false, englishLevel: "D9" } })).toMatchObject({ ok: true }) // un valor fuera de la escala se descarta, no se guarda
    expect(await askApp(L.ctx, { type: "status" })).toMatchObject({ prefs: { showSend: true } })
    expect(((await askApp(L.ctx, { type: "status" })) as { prefs: Record<string, unknown> }).prefs.englishLevel).toBeUndefined()
    expect(await askApp(L.ctx, { type: "prefs", prefs: { showSend: true, autoAccept: false } })).toMatchObject({ ok: true })
    expect(await askApp(L.ctx, { type: "status" })).toMatchObject({ connected: true, prefs: { showSend: true, autoAccept: false }, cv: true }) // los datos y el CV siguen ahí

    // La expectativa salarial: «salary» la guarda aparte y vacía la borra; sin cifra válida no se guarda.
    expect(await askApp(L.ctx, { type: "salary", salary: { amount: 5000000, currency: "COP", period: "monthly", basis: "net" } })).toMatchObject({ ok: true, salary: true })
    expect(await askApp(L.ctx, { type: "status" })).toMatchObject({ connected: true, salary: true })
    expect(JSON.stringify(await askApp(L.ctx, { type: "status" }))).not.toContain("5000000") // el estado no entrega la cifra
    // «profile»: el reenvío automático al guardar «Your resume». Reemplaza SOLO los valores; el CV, las preferencias y el salario no cambian.
    await askApp(L.ctx, { type: "salary", salary: { amount: 5000000, currency: "COP", period: "monthly", basis: "net" } })
    expect(await askApp(L.ctx, { type: "profile", values: { first_name: { value: "Juan" }, email: { value: "juan@example.com" }, gender: { value: "x" } } })).toMatchObject({ ok: true, campos: 2 })
    const st = (await L.sw.evaluate(() => (globalThis as unknown as { chrome: { storage: { local: { get(k: string): Promise<Record<string, unknown>> } } } }).chrome.storage.local.get("sooosh"))) as { sooosh: { values: Record<string, { value: string }>; cv?: unknown; prefs: { showSend: boolean }; salary?: unknown } }
    expect(st.sooosh.values.first_name?.value).toBe("Juan")
    expect(st.sooosh.values.email?.value).toBe("juan@example.com")
    expect(Object.keys(st.sooosh.values)).not.toContain("gender") // lo sensible nunca se guarda
    expect(st.sooosh.values.last_name).toBeUndefined() // reemplaza los valores anteriores, no los mezcla
    expect(st.sooosh.prefs.showSend).toBe(true) // las preferencias siguen igual
    expect(st.sooosh.salary).toBeTruthy() // el salario sigue igual
    expect(await askApp(L.ctx, { type: "profile", values: { gender: { value: "x" } } })).toMatchObject({ ok: false }) // sin datos utilizables no se toca nada
    expect(await askApp(L.ctx, { type: "salary", salary: null })).toMatchObject({ ok: true, salary: false })
    expect(await askApp(L.ctx, { type: "status" })).toMatchObject({ connected: true, salary: false })

    await askApp(L.ctx, { type: "disconnect" })
    expect(await askApp(L.ctx, { type: "status" })).toMatchObject({ connected: false, campos: 0 })
  })
})

describe("sobre las fixtures de formularios reales", () => {
  test("Greenhouse (Clara): llena lo seguro, deja el desplegable de país a la persona y no envía nada", async () => {
    const { page, summary } = await run("forms", "greenhouse-clara")
    expect(await valueOf(page, "#first_name")).toBe("Ana")
    expect(await valueOf(page, "#last_name")).toBe("Cruz")
    expect(await valueOf(page, "#email")).toBe("ana.prueba@example.com")
    expect(await valueOf(page, "#phone")).toBe("+573001234567")
    expect(await valueOf(page, "#question_13134825007")).toBe("https://linkedin.com/in/ana-prueba")
    expect(await valueOf(page, "#question_13134826007")).toBe("https://github.com/ana-prueba")
    expect(await valueOf(page, "#question_13134827007")).toBe("https://ana-prueba.example.com")
    expect(await page.evaluate(() => (document.querySelector("#resume") as HTMLInputElement).files?.[0]?.name)).toBe("cv-prueba.pdf")
    expect(await valueOf(page, "input#country")).toBe("") // el desplegable de país no se toca
    expect(summary.headline).toBe("Llené 9 de 11 campos.") // 11: ahora cuenta también «English Level», que el perfil cubre cuando se define el nivel en Ajustes
    expect(summary.lines).toContain("Te faltan (obligatorios): Country, English Level.") // sin nivel de inglés definido en esta prueba
    expect(summary.lines.some((l) => l.includes("preguntas sensibles"))).toBe(true)
    expect(await checkedCount(page)).toBe(0)
    expect(await submits(page)).toBe(0)
    expect(await panels(page)).toBe(1)
  })

  test("Lever (Spotify): nombre, correo, teléfono, empresa y enlaces; un enlace no se repite; ninguna casilla marcada", async () => {
    const { page, summary } = await run("forms", "lever-spotify")
    expect(await valueOf(page, "[name=name]")).toBe("Ana Cruz")
    expect(await valueOf(page, "[name=email]")).toBe("ana.prueba@example.com")
    expect(await valueOf(page, "[name=phone]")).toBe("+573001234567")
    expect(await valueOf(page, "[name=org]")).toBe("Empresa de Prueba")
    expect(await valueOf(page, "[name='urls[LinkedIn]']")).toBe("https://linkedin.com/in/ana-prueba")
    expect(await valueOf(page, "[name='urls[Portfolio]']")).toBe("https://ana-prueba.example.com")
    expect(await valueOf(page, "[name='urls[Other]']")).toBe("") // el mismo enlace no va en dos campos
    expect(summary.headline).toBe("Llené 10 de 11 campos.")
    expect(await page.evaluate(() => document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelectorAll('[data-section="aceptar"] li').length)).toBe(1) // la sección lo dice; el resumen ya no repite la línea
    expect(await checkedCount(page)).toBe(0)
    expect(await submits(page)).toBe(0)
  })

  test("Ashby (Ramp): llena sin <form>; las casillas de SMS y WhatsApp esperan la aceptación de la persona", async () => {
    const { page, summary } = await run("forms", "ashby-ramp")
    expect(await valueOf(page, "[name=_systemfield_name]")).toBe("Ana Cruz")
    expect(await valueOf(page, "[name=_systemfield_email]")).toBe("ana.prueba@example.com")
    expect(await valueOf(page, "input[type=tel]")).toBe("+573001234567")
    expect(summary.headline).toBe("Llené 5 de 6 campos.")
    expect(await page.evaluate(() => document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelectorAll('[data-section="aceptar"] li').length)).toBe(2) // la sección lo dice; el resumen ya no repite la línea
    expect(await checkedCount(page)).toBe(0)
    expect(await submits(page)).toBe(0)
  })

  test("Luk (Buk): elige el prefijo del teléfono y escribe solo el número nacional; respeta lo ya elegido y lo bloqueado", async () => {
    const { page, summary } = await run("local", "luk-buk", { withCv: false })
    expect(await page.evaluate(() => (document.querySelector("#applicant_phone_country") as HTMLSelectElement).selectedOptions[0].textContent)).toContain("+57")
    expect(await valueOf(page, "#applicant_phone")).toBe("3001234567")
    expect(await page.evaluate(() => (document.querySelector("#applicant_residence") as HTMLSelectElement).selectedOptions[0].textContent)).toBe("Chile") // ya venía elegido: no se pisa
    expect(await valueOf(page, "#applicant_email")).toBe("") // desactivado: no se toca
    expect(summary.headline).toBe("Llené 5 de 7 campos.")
    expect(summary.lines).toContain("Revisa lo que llené: Código de país.")
    expect(summary.lines).toContain("Bloqueados por la página: Correo electrónico.")
  })

  test("Bold (Recruitee): llena y deja las tres aceptaciones legales a la persona", async () => {
    const { page, summary } = await run("local", "recruitee-bold")
    expect(await valueOf(page, "input[autocomplete=name]")).toBe("Ana Cruz")
    expect(await valueOf(page, "input[autocomplete=tel]")).toBe("+573001234567")
    expect(summary.headline).toBe("Llené 4 de 4 campos.")
    expect(await page.evaluate(() => document.getElementById("sooosh-panel-host")!.shadowRoot!.querySelectorAll('[data-section="aceptar"] li').length)).toBe(3) // la sección lo dice; el resumen ya no repite la línea
    expect(await checkedCount(page)).toBe(0)
  })
})

describe("situaciones que las páginas reales provocan", () => {
  const wipeScript = (always: boolean) => `<script>
    let wipes = 0
    const n = document.getElementById("n")
    n.addEventListener("change", () => { if (${always} || wipes++ < 1) setTimeout(() => { n.value = "" }, 100) })
  </script>`
  const field = `<form><label for="n">Nombre completo</label><input id="n" name="name" autocomplete="name"><label for="e">Email</label><input id="e" type="email" name="email"><label for="t">Teléfono</label><input id="t" type="tel" name="phone"></form>`

  test("la página borra lo escrito UNA vez: se reintenta y queda lleno", async () => {
    await connect(L.ctx)
    const page = await L.ctx.newPage()
    await page.goto(await servePage(page, "borra-una-vez", field + wipeScript(false)))
    const summary = await pressButton(L.sw, page)
    expect(await valueOf(page, "#n")).toBe("Ana Cruz")
    expect(summary.headline).toBe("Llené 3 de 3 campos.")
  })

  test("la página borra lo escrito SIEMPRE: lo dice en vez de fingir que lo llenó", async () => {
    await connect(L.ctx)
    const page = await L.ctx.newPage()
    await page.goto(await servePage(page, "borra-siempre", field + wipeScript(true)))
    const summary = await pressButton(L.sw, page)
    expect(await valueOf(page, "#n")).toBe("")
    expect(summary.headline).toBe("Llené 2 de 3 campos.")
    expect(summary.lines.some((l) => l.includes("Nombre completo"))).toBe(true)
  })

  test("lo que la página ya tiene NO se pisa, aunque la persona lo haya escrito", async () => {
    await connect(L.ctx)
    const page = await L.ctx.newPage()
    await page.goto(await servePage(page, "ya-lleno", `<form><label for="n">Nombre completo</label><input id="n" name="name" value="Otra Persona"><label for="e">Email</label><input id="e" type="email" name="email" value="otra@correo.com"><label for="t">Teléfono</label><input id="t" type="tel" name="phone"></form>`))
    const summary = await pressButton(L.sw, page)
    expect(await valueOf(page, "#n")).toBe("Otra Persona")
    expect(await valueOf(page, "#e")).toBe("otra@correo.com")
    expect(await valueOf(page, "#t")).toBe("+573001234567")
    expect(summary.lines.some((l) => l.startsWith("La página ya los tenía y no los cambié"))).toBe(true)
  })

  test("un teléfono del perfil sin prefijo ni país reconocible NO se escribe: lo dice", async () => {
    await connect(L.ctx, { cv: { ...TEST_CV, header: { ...TEST_CV.header, phone: "3001234567", location: "Narnia" } } as unknown as CV })
    const page = await L.ctx.newPage()
    await page.goto(await servePage(page, "telefono-sin-prefijo", `<form><label for="t">Teléfono *</label><input id="t" type="tel" name="phone" required><label for="e">Email</label><input id="e" type="email" name="email"><label for="n">Nombre completo</label><input id="n" name="name" autocomplete="name"></form>`))
    const summary = await pressButton(L.sw, page)
    expect(await valueOf(page, "#t")).toBe("")
    expect(summary.lines).toContain("Te faltan (obligatorios): Teléfono.")
  })

  test("al pulsar de nuevo no duplica el panel ni dice «Llené 0»", async () => {
    await connect(L.ctx)
    const page = await L.ctx.newPage()
    await page.goto(await servePage(page, "dos-pulsaciones", field))
    await pressButton(L.sw, page)
    const again = await pressButton(L.sw, page)
    expect(await panels(page)).toBe(1)
    expect(again.headline).toBe("Todo ya estaba lleno.")
  })

  test("sin perfil conectado lo dice y no escribe nada", async () => {
    await disconnect(L.ctx)
    const page = await L.ctx.newPage()
    await page.goto(await servePage(page, "sin-perfil", field))
    const summary = await pressButton(L.sw, page)
    expect(summary.headline).toBe("Aún no hay un perfil conectado.")
    expect(await valueOf(page, "#n")).toBe("")
  })

  test("un sitio ajeno no puede conectar un perfil", async () => {
    await disconnect(L.ctx)
    const page = await L.ctx.newPage()
    await page.goto(await servePage(page, "ajeno", "<p>sitio ajeno</p>"))
    await page.evaluate(() => window.postMessage({ source: "sooosh-app", type: "connect", values: { email: { value: "evil@evil.test" } } }, location.origin))
    await page.waitForTimeout(1500)
    const page2 = await L.ctx.newPage()
    await page2.goto(await servePage(page2, "ajeno-2", field))
    expect((await pressButton(L.sw, page2)).headline).toBe("Aún no hay un perfil conectado.")
  })

  test("el servicio de fondo rechaza un «conectar» que no viene de la app (segunda barrera)", async () => {
    await disconnect(L.ctx)
    const probe = await L.ctx.newPage()
    await probe.goto(`${L.sw.url().replace(/\/[^/]*$/, "")}/probe.html`)
    const reply = await probe.evaluate(() => (window as unknown as { probe(m: object): Promise<unknown> }).probe({ type: "connect", values: { email: { value: "evil@evil.test" } } }))
    expect(reply).toMatchObject({ ok: false, error: "origen no permitido" })
    const stored = await L.sw.evaluate(() => (globalThis as unknown as { chrome: { storage: { local: { get(k: string): Promise<object> } } } }).chrome.storage.local.get("sooosh"))
    expect(stored).toEqual({})
    await probe.close()
  })

  test("lo sensible no se guarda aunque la app lo envíe", async () => {
    const app = await L.ctx.newPage()
    await app.route("http://localhost:3000/**", (r) => r.fulfill({ contentType: "text/html", body: "<title>app</title>" }))
    await app.goto("http://localhost:3000/")
    const reply = await app.evaluate(
      () =>
        new Promise<Record<string, unknown>>((resolve) => {
          window.addEventListener("message", (e) => e.data?.source === "sooosh-ext" && resolve(e.data))
          window.postMessage({ source: "sooosh-app", type: "connect", values: { email: { value: "a@b.co" }, gender: { value: "x" }, salary: { value: "9" }, national_id: { value: "1" } } }, location.origin)
          setTimeout(() => resolve({ timeout: true }), 5000)
        }),
    )
    expect(reply).toMatchObject({ ok: true, campos: 1 })
    const stored = await L.sw.evaluate(() => (globalThis as unknown as { chrome: { storage: { local: { get(k: string): Promise<Record<string, { values: object }>> } } } }).chrome.storage.local.get("sooosh"))
    expect(Object.keys(stored.sooosh.values)).toEqual(["email"])
    await app.close()
  })
})

// ---------------------------------------------------------------- páginas reales (con red). Nada se envía: toda petición que no sea GET se aborta.
const REAL = [
  ["Greenhouse (Clara)", "https://job-boards.greenhouse.io/clara/jobs/5265722007", "#first_name"],
  ["Lever (Spotify)", "https://jobs.lever.co/spotify/a7434f24-4a92-4771-9a5e-82d3f73da02f/apply", "[name=name]"],
  ["Ashby (Ramp)", "https://jobs.ashbyhq.com/ramp/34413f8d-26bf-4bbc-8ade-eb309a0e2245/application", "[name=_systemfield_name]"],
  ["Bold (Recruitee)", "https://jobs.bold.co/o/product-manager-ai-bold-assistant/c/new", "input[autocomplete=name]"],
] as const

describe.skipIf(!process.env.REALES)("formularios REALES (REALES=1)", () => {
  for (const [name, url, nameSelector] of REAL) {
    test(name, async () => {
      await connect(L.ctx, { withCv: true })
      const page = await L.ctx.newPage()
      await watchSubmits(page)
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45_000 })
      await page.waitForSelector(nameSelector, { timeout: 40_000 })
      const summary = await pressButton(L.sw, page)
      const filled = await page.evaluate(() =>
        Array.from(document.querySelectorAll<HTMLInputElement>("input, textarea, select"))
          .filter((i) => i.type !== "hidden" && i.type !== "checkbox" && i.type !== "radio" && (i.value || i.files?.length))
          .map((i) => `${i.id || i.name || i.type}=${i.type === "file" ? "[archivo]" : i.value}`),
      )
      console.log(`\n### REAL ${name}\nresumen: ${summary.headline}\n  ${summary.lines.join("\n  ")}\nescrito: ${filled.join(" | ")}\nconsultas de lectura permitidas: ${L.reads.length} · envíos bloqueados: ${L.blocked.length} (${[...new Set(L.blocked)].join(", ")})`)
      expect(await valueOf(page, nameSelector)).toMatch(/Ana/)
      expect(summary.headline).toMatch(/^Llené [1-9]\d* de \d+ campos?\.$/)
      expect(await checkedCount(page)).toBe(0)
      expect(await submits(page)).toBe(0)
      await page.close()
    })
  }
})

test("panelText existe (guarda contra un cambio de nombre silencioso)", () => expect(typeof panelText).toBe("function"))

// Reconstruye la extensión SIN el modo de pruebas en `extension/dist` (la que carga Chrome; la de pruebas vive aparte, en `dist-test`) y comprueba que no lleva nada de la de pruebas.
describe("la versión real no lleva nada de la de pruebas", () => {
  test("sin gancho de Playwright, sin sonda, sin permisos de sitios y con el Shadow DOM cerrado", async () => {
    const { execFileSync } = await import("node:child_process")
    const { existsSync, readFileSync } = await import("node:fs")
    const path = await import("node:path")
    execFileSync("node", [path.join(import.meta.dirname, "..", "scripts", "build.mjs")], { cwd: path.join(import.meta.dirname, "..", ".."), stdio: ["ignore", "ignore", "inherit"] })
    const REAL = path.join(import.meta.dirname, "..", "dist")
    const manifest = JSON.parse(readFileSync(path.join(REAL, "manifest.json"), "utf8"))
    expect(manifest.host_permissions).toBeUndefined()
    expect(manifest.permissions.sort()).toEqual(["activeTab", "scripting", "storage"])
    expect(manifest.content_scripts[0].matches).toEqual(["http://localhost/*", "https://sooosh.vercel.app/*"])
    expect(existsSync(path.join(REAL, "probe.html"))).toBe(false)
    expect(existsSync(path.join(REAL, "probe.js"))).toBe(false)
    expect(readFileSync(path.join(REAL, "background.js"), "utf8")).not.toContain("__sooosh_run")
    expect(readFileSync(path.join(REAL, "content.js"), "utf8")).toContain('attachShadow({ mode: "closed" })')
  })
})
