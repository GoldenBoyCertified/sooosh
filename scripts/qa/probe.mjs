// Inspecciona un elemento por texto: su HTML, tamaño y los de sus padres. PAGES=/ruta TEXT="texto" W=375
import { webkit } from "playwright"
import { makeUser, cleanup, BASE } from "./lib.mjs"
let u
try {
  u = await makeUser("probe")
  const b = await webkit.launch()
  const w = Number(process.env.W ?? 375)
  const ctx = await b.newContext({ viewport: { width: w, height: 812 }, isMobile: w < 1000, hasTouch: w < 1000 })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  const page = await ctx.newPage()
  await page.goto(BASE + process.env.PAGES, { waitUntil: "load" }); await page.waitForTimeout(3000)
  const r = await page.evaluate((t) => {
    const el = [...document.querySelectorAll("body *")].find((e) => e.children.length === 0 && e.textContent.trim() === t)
    if (!el) return "no encontrado"
    const out = []
    for (let e = el, i = 0; e && i < 5; e = e.parentElement, i++) { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); out.push(`${e.tagName.toLowerCase()}.${(e.className?.toString() ?? "").slice(0, 110)} → ${Math.round(r.width)}×${Math.round(r.height)} display:${cs.display} overflow:${cs.overflow}`) }
    return out.join("\n")
  }, process.env.TEXT)
  console.log(r)
  await b.close()
} finally { await cleanup() }
