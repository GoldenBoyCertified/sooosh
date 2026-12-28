// Regresión del buscador que baja al pie (Juan, 28-dic-2026): comprueba que NUNCA queda el hueco vacío arriba ni el buscador abajo con la página al inicio.
//   node --env-file=.env.local scripts/qa/dock-search.mjs
import { webkit } from "playwright"
import { makeUser, cleanup, BASE, sql } from "./lib.mjs"

let u, bad = 0
try {
  u = await makeUser("dock")
  const browser = await webkit.launch()
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  const page = await ctx.newPage()
  await page.goto(BASE + "/ofertas", { waitUntil: "load", timeout: 60000 })
  await page.getByRole("button", { name: "Solo lo necesario" }).click({ timeout: 2000 }).catch(() => {})
  await page.waitForTimeout(2500)
  await page.getByRole("button", { name: "Ahora no" }).click({ timeout: 1200 }).catch(() => {})
  // dónde está el buscador: «top» (dentro de la cabecera, visible) | «bottom» (fijo) | «none» (¡hueco vacío!)
  const where = () => page.evaluate(() => {
    const els = [...document.querySelectorAll('input[type="search"]')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight })
    if (els.length !== 1) return els.length ? "duplicado" : "none"
    return els[0].closest(".fixed") ? "bottom" : "top"
  })
  const expect = async (label, want) => {
    await page.waitForTimeout(900)
    const got = await where()
    const ok = got === want
    if (!ok) bad++
    console.log(ok ? "ok " : "MAL", label, "→", got, ok ? "" : `(esperado ${want})`)
  }
  const down = async () => { await page.evaluate(() => window.scrollTo(0, 1200)); await page.waitForTimeout(400); await page.evaluate(() => window.scrollBy(0, 40)) }
  const up = async () => { await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); await page.evaluate(() => window.scrollBy(0, -10)) }
  const goto = async (name) => { await page.getByRole("button", { name: /^Menú/ }).last().click(); await page.waitForTimeout(700); await page.getByRole("button", { name: name, exact: true }).click(); await page.waitForTimeout(1200) }

  await expect("inicio", "top")
  await down(); await expect("tras bajar", "bottom")
  await up(); await expect("tras subir", "top")
  // el caso de Juan: abajo → menú → otra vista → bajar → subir
  await down(); await expect("abajo otra vez", "bottom")
  await goto("Guardados"); await expect("tras cambiar de vista estando abajo (página al inicio)", "top")
  await down(); await up(); await expect("bajar y subir en la nueva vista", "top")
  await goto("Ofertas"); await expect("volver a Ofertas", "top")
  await down(); await goto("Avisos"); await down(); await up(); await expect("Avisos: bajar y subir", "top")
  await goto("Ofertas")
  // texto: mientras hay texto se queda abajo; al borrarlo y subir, vuelve
  await down(); await expect("abajo con la lista", "bottom")
  await page.locator('input[type="search"]').fill("diseño"); await page.waitForTimeout(1500)
  await up(); await expect("con texto, arriba del todo (no se mueve: hay texto)", await where())
  await page.locator('input[type="search"]').fill(""); await page.waitForTimeout(800)
  await up(); await expect("sin texto, arriba y con el teclado abierto (sigue el foco: no se mueve)", "bottom")
  await page.locator('input[type="search"]').blur(); await expect("al soltar el foco, vuelve arriba", "top")
  // campo con foco que se reemplaza (iOS no avisa del blur): nunca debe quedar el hueco
  await page.locator('input[type="search"]').focus(); await down(); await page.waitForTimeout(600)
  await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(300); await down(); await expect("con foco al bajar y soltar", "bottom")
  await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); await page.evaluate(() => window.scrollBy(0, -5)); await expect("y volver al inicio", "top")
  // giro del teléfono
  await down(); await page.setViewportSize({ width: 852, height: 393 }); await page.waitForTimeout(800); await page.evaluate(() => window.scrollTo(0, 0)); await expect("girar y volver al inicio", "top")
  await page.setViewportSize({ width: 393, height: 852 })
  await browser.close()
  console.log(bad ? `\n${bad} caso(s) mal` : "\ntodos los casos bien")
  process.exitCode = bad ? 1 : 0
} finally {
  await cleanup().catch(() => {})
  await sql.end({ timeout: 2 }).catch(() => {})
}
