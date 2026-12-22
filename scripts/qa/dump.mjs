// Vuelca en texto los controles visibles de una pantalla (para escribir recorridos). PAGES=/ruta CLICK="texto" (opcional)
import { webkit } from "playwright"
import { makeUser, cleanup, BASE, sql } from "./lib.mjs"
let u
try {
  u = await makeUser("dump")
  await sql`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, origin) values (${u.id}, 'https://example.com/a', 'https://example.com/a', 'Product Designer Sr', 'Acme', '{}'::jsonb, 'texto', 'enlace')`
  const b = await webkit.launch()
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  const page = await ctx.newPage()
  await page.goto(BASE + process.env.PAGES, { waitUntil: "load" }); await page.waitForTimeout(3000)
  if (process.env.CLICK) { await page.getByRole("button", { name: process.env.CLICK }).first().click(); await page.waitForTimeout(1200) }
  const r = await page.evaluate(() => [...document.querySelectorAll("button,a[href],input,textarea,select,[role=tab],[role=switch],[role=menuitem],[role=option]")].filter((e) => e.getBoundingClientRect().width && getComputedStyle(e).visibility !== "hidden" && e.getAttribute("aria-hidden") !== "true").map((e) => `${e.tagName.toLowerCase()}${e.getAttribute("role") ? "[" + e.getAttribute("role") + "]" : ""}${e.type ? "(" + e.type + ")" : ""} «${(e.getAttribute("aria-label") || e.textContent || e.getAttribute("placeholder") || "").trim().replace(/\s+/g, " ").slice(0, 60)}»`))
  console.log(r.join("\n"))
  await b.close()
} finally { await cleanup() }
