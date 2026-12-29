// Fila de títulos desplazable (Juan, 28-dic-2026): comprueba que se desplaza de lado sin desbordar la página, que el título actual queda a la vista al cambiar de vista y que la página sigue desplazándose en vertical.
//   node --env-file=.env.local scripts/qa/title-rail.mjs <carpeta>
import { mkdirSync } from "node:fs"
import { webkit } from "playwright"
import { makeUser, cleanup, BASE, sql } from "./lib.mjs"
const OUT = process.argv[2] ?? "/tmp/title-rail"; mkdirSync(OUT, { recursive: true })
let u, bad = 0
const check = (ok, msg) => { if (!ok) bad++; console.log(ok ? "ok " : "MAL", msg) }
try {
  u = await makeUser("rail")
  const b = await webkit.launch()
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  const p = await ctx.newPage(); await p.goto(BASE + "/ofertas", { waitUntil: "load", timeout: 60000 })
  await p.getByRole("button", { name: "Solo lo necesario" }).click({ timeout: 2000 }).catch(() => {})
  await p.waitForTimeout(2500); await p.getByRole("button", { name: "Ahora no" }).click({ timeout: 1200 }).catch(() => {})
  const m = () => p.evaluate(() => { const r = document.querySelector('nav[aria-label="Secciones"] > div'); const act = r.querySelector('[aria-current="page"]'); const ar = act.getBoundingClientRect(); const rr = r.getBoundingClientRect(); const cs = getComputedStyle(r); return { sw: r.scrollWidth, cw: r.clientWidth, left: r.scrollLeft, pageX: document.documentElement.scrollWidth > innerWidth, activeVisible: ar.left >= rr.left - 1 && ar.right <= rr.right + 1, ox: cs.overflowX, oy: cs.overflowY, ob: cs.overscrollBehaviorX, ta: cs.touchAction, h: Math.round(act.getBoundingClientRect().height) } })
  let x = await m()
  check(x.sw > x.cw, `la fila se desplaza (ancho ${x.sw} > ${x.cw})`)
  check(!x.pageX, "la página no desborda en horizontal")
  check(x.oy === "hidden" && x.ox === "auto" && x.ob === "contain", `solo horizontal y contenida (${x.ox}/${x.oy}/${x.ob})`)
  check(x.ta === "auto", `no bloquea el gesto vertical (touch-action: ${x.ta})`)
  check(x.h >= 44, `objetivo táctil de ${x.h} px`)
  await p.screenshot({ path: `${OUT}/inicio.png` })
  await p.evaluate(() => { document.querySelector('nav[aria-label="Secciones"] > div').scrollLeft = 9999 }); await p.waitForTimeout(500)
  await p.screenshot({ path: `${OUT}/final.png` })
  x = await m(); check(!x.pageX, "tras desplazar al final, la página sigue sin desbordar")
  await p.evaluate(() => { document.querySelector('nav[aria-label="Secciones"] > div').scrollLeft = 0 }); await p.waitForTimeout(400)
  await p.getByRole("button", { name: "Fuentes", exact: true }).first().click(); await p.waitForTimeout(1500)
  x = await m(); check(x.activeVisible && x.left > 0, `al elegir «Fuentes» el título queda a la vista (scrollLeft ${Math.round(x.left)})`)
  await p.screenshot({ path: `${OUT}/fuentes.png` })
  await p.getByRole("button", { name: "Ofertas", exact: true }).first().click(); await p.waitForTimeout(3500)
  await p.evaluate(() => window.scrollTo(0, 600)); await p.waitForTimeout(300)
  check((await p.evaluate(() => scrollY)) > 0, "la página se desplaza en vertical")
  await b.close()
  console.log(bad ? `\n${bad} mal` : "\ntodo bien"); process.exitCode = bad ? 1 : 0
} finally { await cleanup().catch(() => {}); await sql.end({ timeout: 2 }).catch(() => {}) }
