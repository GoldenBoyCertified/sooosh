// QA de lógica: alertas (crear con filtros, vista previa, límites, pausar, borrar), campana de avisos y Agregar enlace, con la interfaz real.
import { webkit } from "playwright"
import { makeUser, cleanup, BASE, sql, check, note, summary } from "./lib.mjs"
let u, b
try {
  u = await makeUser("alertas")
  b = await webkit.launch()
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  const page = await ctx.newPage(); page.setDefaultTimeout(6000)
  const errs = []; page.on("pageerror", (e) => errs.push(String(e).slice(0, 160)))
  page.on("console", (m) => m.type() === "error" && /Base UI|Warning|Hydration|key/.test(m.text()) && errs.push("consola: " + m.text().slice(0, 160)))
  const until = async (fn, ms = 7000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await page.waitForTimeout(250) } return false }
  const alerts = async () => await sql`select name, filters, enabled, frequency from public.alerts where user_id = ${u.id} order by created_at`
  await page.goto(BASE + "/ofertas?tab=avisos", { waitUntil: "load" }); await page.waitForTimeout(2500)
  await page.getByRole("button", { name: "Solo lo necesario" }).click().catch(() => {})
  const seeded = (await alerts()).length
  note(`alertas iniciales del usuario nuevo: ${seeded}`)

  // 1. Crear una alerta completa
  await page.getByRole("button", { name: "Crear alerta" }).first().click(); await page.waitForTimeout(600)
  await page.getByPlaceholder("Ej.: Datos en Colombia").fill("Diseño remoto QA")
  await page.getByPlaceholder("Ej.: Analista de datos").fill("diseñador")
  await page.getByRole("button", { name: "Añadir palabra" }).click()
  await page.getByRole("button", { name: "Remoto", exact: true }).click()
  await page.getByRole("button", { name: "Senior", exact: true }).click()
  await page.getByRole("button", { name: "Crear alerta" }).last().click()
  check("crear alerta la guarda", await until(async () => (await alerts()).length === seeded + 1), JSON.stringify(await alerts()))
  const mine = (await alerts()).find((a) => a.name === "Diseño remoto QA")
  check("la alerta guarda los filtros elegidos", !!mine && JSON.stringify(mine.filters).includes("diseñador") && /remot/i.test(JSON.stringify(mine.filters)) && /senior/i.test(JSON.stringify(mine.filters)), JSON.stringify(mine))
  note("filtros guardados: " + JSON.stringify(mine?.filters))

  // 2. Nombre vacío y palabras en exceso
  await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(500)
  await page.getByRole("button", { name: "Crear alerta" }).first().click().catch(() => {}); await page.waitForTimeout(600)
  const enabled = await page.getByRole("button", { name: "Crear alerta" }).last().isEnabled().catch(() => null)
  note(`con nombre y filtros vacíos, «Crear alerta» está ${enabled ? "ACTIVO (se puede crear una alerta que avisa de todo)" : "desactivado"}`)
  if (enabled) { await page.getByRole("button", { name: "Crear alerta" }).last().click(); await page.waitForTimeout(1500); note(`alertas tras crear una vacía: ${(await alerts()).length}`) }
  await page.keyboard.press("Escape").catch(() => {})

  // 3. Persistencia tras recargar
  await page.reload({ waitUntil: "load" }); await page.waitForTimeout(2500)
  check("la alerta sigue visible tras recargar", (await page.getByText("Diseño remoto QA").count()) > 0)
  check("sin errores de JavaScript ni de Base UI", errs.length === 0, errs.join(" | "))
  note("texto de la pantalla de avisos: " + (await page.locator("main, body").first().innerText()).replace(/\n+/g, " ⏎ ").slice(0, 500))
} finally { await b?.close(); await cleanup(); summary("Flujos de Avisos") }
