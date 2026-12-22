// Lista los campos/botones sin nombre accesible con su HTML, para saber qué componente corregir.
import { webkit } from "playwright"
import { makeUser, cleanup, BASE } from "./lib.mjs"
let u
try {
  u = await makeUser("nombres")
  const b = await webkit.launch()
  const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  for (const p of (process.env.PAGES ?? "/ofertas,/cv,/ajustes,/").split(",")) {
    const page = await ctx.newPage()
    await page.goto(BASE + p, { waitUntil: "load" }).catch(() => {}); await page.waitForTimeout(3000)
    const r = await page.evaluate(() => [...document.querySelectorAll("button,a[href],[role=button],[role=tab],[role=switch],[role=checkbox],input:not([type=hidden]),select,textarea")].filter((el) => {
      const cs = getComputedStyle(el)
      if (cs.display === "none") return false
      const name = (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.textContent || el.getAttribute("title") || el.getAttribute("placeholder") || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) || el.closest("label")?.textContent || "").trim()
      return !name
    }).map((el) => el.outerHTML.slice(0, 260)))
    console.log(p, r.length); r.forEach((h) => console.log("   ", h))
    await page.close()
  }
  await b.close()
} finally { await cleanup() }
