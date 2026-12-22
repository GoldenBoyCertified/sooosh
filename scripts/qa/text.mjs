// Texto visible de una pantalla con datos sembrados (para comprobar qué ve la persona). PAGES=/ruta
import { webkit } from "playwright"
import { makeUser, cleanup, BASE, sql } from "./lib.mjs"
let u
try {
  u = await makeUser("texto")
  const [c] = await sql`insert into public.collections (user_id, name) values (${u.id}, 'Diseño QA') returning id`
  await sql`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, origin, collection_id, note) values (${u.id}, 'https://example.com/a', 'https://example.com/a', 'Product Designer Sr', 'Acme', '{}'::jsonb, 'texto', 'enlace', ${c.id}, 'Llamar el lunes')`
  const b = await webkit.launch()
  const ctx = await b.newContext({ viewport: { width: Number(process.env.W ?? 1280), height: 900 } })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  const page = await ctx.newPage()
  await page.goto(BASE + process.env.PAGES, { waitUntil: "load" }); await page.waitForTimeout(3500)
  console.log((await page.locator("body").innerText()).replace(/\n+/g, " ⏎ ").slice(0, 1500))
  await b.close()
} finally { await cleanup() }
