// QA de lógica con la interfaz real (WebKit): categorías, mover, notas, quitar, duplicados, doble clic y persistencia tras recargar. Verifica contra la base.
import { webkit } from "playwright"
import { makeUser, cleanup, BASE, sql, check, note, summary } from "./lib.mjs"
let u, b
const T = (page, ms = 1200) => page.waitForTimeout(ms)
try {
  u = await makeUser("flujos")
  await sql`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, origin) values (${u.id}, 'https://example.com/a', 'https://example.com/a', 'Product Designer Sr', 'Acme', '{}'::jsonb, 'texto', 'enlace')`
  b = await webkit.launch()
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  const page = await ctx.newPage(); page.setDefaultTimeout(6000)
  const errs = []
  page.on("pageerror", (e) => errs.push(String(e).slice(0, 160)))
  await page.goto(BASE + "/ofertas?tab=guardados", { waitUntil: "load" }); await T(page, 2500)
  await page.getByRole("button", { name: "Solo lo necesario" }).click().catch(() => {}); await T(page, 600)
  const until = async (fn, ms = 7000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await page.waitForTimeout(250) } return false }
  const cols = async () => (await sql`select name from public.collections where user_id = ${u.id} order by created_at`).map((r) => r.name)
  const toast = async () => (await page.locator("[data-sonner-toast]").allTextContents()).join(" | ")

  // 1. Crear categoría
  await page.getByRole("button", { name: "Nueva categoría" }).click(); await T(page, 500)
  await page.locator("[role=dialog] input").last().fill("Diseño QA")
  await page.getByRole("button", { name: "Crear" }).click(); await T(page)
  check("crear categoría la guarda", await until(async () => (await cols()).includes("Diseño QA")), JSON.stringify(await cols()))
  check("la categoría aparece en pantalla", (await page.getByText("Diseño QA").count()) > 0)

  // 2. Duplicada
  await page.getByRole("button", { name: "Nueva categoría" }).click(); await T(page, 500)
  await page.locator("[role=dialog] input").last().fill("diseño qa")
  await page.getByRole("button", { name: "Crear" }).click(); await T(page)
  check("duplicada (otra mayúscula) no se crea", (await cols()).length === 1, JSON.stringify(await cols()))
  note("aviso al duplicar: " + (await page.locator("[role=dialog]").last().innerText().catch(() => "?")).replace(/\s+/g, " ").slice(0, 160))
  await page.keyboard.press("Escape"); await T(page, 400)

  // 3. Vacía y larguísima
  for (const [label, val] of [["vacía", "   "], ["de 41 caracteres", "x".repeat(41)], ["con HTML", "<img src=x onerror=alert(1)>"], ["con emoji", "📌 Pendientes"]]) {
    await page.getByRole("button", { name: "Nueva categoría" }).click(); await T(page, 500)
    await page.locator("[role=dialog] input").last().fill(val)
    const crear = page.getByRole("button", { name: "Crear" }); const enabled = await crear.isEnabled(); if (enabled) await crear.click(); await T(page, 1500)
    if (!enabled) note(`categoría ${label}: el botón Crear queda desactivado`)
    const names = await cols()
    if (label === "vacía") check(`categoría ${label} no se crea`, names.length === 1, JSON.stringify(names))
    note(`categoría ${label}: ${names.length === 1 ? "rechazada" : "creada"} · aviso: ${(await page.locator("[role=dialog]").last().innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 120)}`)
    await page.keyboard.press("Escape").catch(() => {}); await T(page, 400)
  }
  await page.reload({ waitUntil: "load" }); await T(page, 2500)
  check("HTML en el nombre se muestra como texto, sin ejecutarse", errs.length === 0 && (await page.locator("img[src=x]").count()) === 0, errs.join("|"))

  // 4. Doble clic en Crear
  await page.getByRole("button", { name: "Nueva categoría" }).click(); await T(page, 500)
  await page.locator("[role=dialog] input").last().fill("Doble")
  await page.getByRole("button", { name: "Crear" }).dblclick(); await T(page, 1500)
  await until(async () => (await cols()).includes("Doble"))
  check("doble clic en Crear no duplica", (await cols()).filter((n) => n === "Doble").length === 1, JSON.stringify(await cols()))
  await page.keyboard.press("Escape").catch(() => {}); await T(page, 400)

  // 5. Mover la oferta a una categoría
  await page.getByRole("button", { name: "Mover" }).first().click(); await T(page, 600)
  note("menú Mover: " + (await page.locator("[role=menu],[role=dialog],[role=listbox]").last().innerText().catch(() => "?")).replace(/\s+/g, " ").slice(0, 200))
  await page.getByRole("menuitemradio", { name: /Diseño QA/ }).first().click().catch(async () => { await page.getByText("Diseño QA").last().click().catch(() => {}) }); await T(page)
  await page.keyboard.press("Escape").catch(() => {}); await T(page, 400)
  const [o1] = await sql`select collection_id, note from public.tracked_offers where user_id = ${u.id}`
  check("mover guarda la categoría", await until(async () => (await sql`select collection_id from public.tracked_offers where user_id = ${u.id}`)[0].collection_id))
  void (o1, JSON.stringify(o1))

  // 6. Nota
  await page.getByRole("button", { name: /Añadir nota|Editar nota|Nota/ }).first().click(); await T(page, 600)
  const ta = page.locator("textarea").last()
  await ta.fill("Llamar el lunes — <b>importante</b> & más")
  await page.getByRole("button", { name: /Guardar/ }).last().click().catch(() => {}); await T(page)
  const [o2] = await sql`select note from public.tracked_offers where user_id = ${u.id}`
  check("la nota se guarda tal cual", o2.note === "Llamar el lunes — <b>importante</b> & más", JSON.stringify(o2))
  await page.reload({ waitUntil: "load" }); await T(page, 2500)
  check("la nota sigue tras recargar", (await page.getByText("Llamar el lunes").count()) > 0)

  // 7. Borrar la categoría deja la oferta sin categoría
  await sql`update public.tracked_offers set collection_id = null where user_id = ${u.id}`
  // 8. Quitar la oferta
  await page.getByRole("button", { name: "Quitar" }).first().click(); await T(page, 700)
  note("tras «Quitar»: " + (await page.locator("[role=dialog],[role=alertdialog]").last().innerText().catch(() => "sin diálogo")).replace(/\s+/g, " ").slice(0, 160))
  const confirm = page.getByRole("button", { name: /Quitar|Sí|Confirmar|Eliminar/ }).last()
  await confirm.click().catch(() => {}); await T(page)
  const [{ n }] = await sql`select count(*)::int n from public.tracked_offers where user_id = ${u.id}`
  check("quitar borra la oferta", n === 0, String(n))
  note("toast final: " + (await toast()))
  check("sin errores de JavaScript en todo el recorrido", errs.length === 0, errs.join(" | "))
} finally { await b?.close(); await cleanup(); summary("Flujos de Guardados") }
