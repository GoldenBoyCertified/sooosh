// Cuenta cuántas peticiones /api dispara cada pantalla al cargar (con sesión de prueba). Un límite por minuto bajo con muchas peticiones por pantalla = 429 para personas reales.
import { webkit } from "playwright"
import { makeUser, cleanup, BASE } from "./lib.mjs"
let u
try {
  u = await makeUser("conteo")
  const b = await webkit.launch()
  for (const [w, isM] of [[375, true], [1280, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: 800 }, isMobile: isM, hasTouch: isM })
    const host = new URL(BASE).hostname
    await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
    for (const p of ["/ofertas", "/ofertas?tab=guardados", "/ofertas?tab=fuentes", "/cv", "/ajustes", "/notificaciones"]) {
      const page = await ctx.newPage(); const hits = {}
      page.on("request", (r) => { const x = new URL(r.url()); if (x.pathname.startsWith("/api/")) hits[x.pathname] = (hits[x.pathname] ?? 0) + 1 })
      await page.goto(BASE + p, { waitUntil: "load" }).catch(() => {}); await page.waitForTimeout(3500)
      const total = Object.values(hits).reduce((a, b) => a + b, 0)
      console.log(`[${w}] ${p.padEnd(24)} ${String(total).padStart(3)} peticiones`, total > 12 ? JSON.stringify(hits) : "")
      await page.close()
    }
    await ctx.close()
  }
  await b.close()
} finally { await cleanup() }
