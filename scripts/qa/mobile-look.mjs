// Mirada móvil: entra como un usuario de prueba temporal (se borra siempre) en WebKit con tamaño de iPhone, recorre las pantallas, mide (controles a la vista, alturas de botón, tamaños de letra)
// y guarda una captura por pantalla. Pedido por Juan el 28-dic-2026 («usa Playwright, no voy a tomar capturas de cada cosa»).
//   node --env-file=.env.local scripts/qa/mobile-look.mjs <carpeta>      (W=393 H=852 PAGES=... opcional)
import { mkdirSync, writeFileSync } from "node:fs"
import { webkit } from "playwright"
import { makeUser, cleanup, BASE, sql } from "./lib.mjs"

const OUT = process.argv[2] ?? "docs/QA/mobile-look"
mkdirSync(OUT, { recursive: true })
const W = Number(process.env.W ?? 393), H = Number(process.env.H ?? 852)
let u
const report = []
try {
  u = await makeUser("movil")
  const offer = { title: "x", company: "Acme", language: "es", requirements: ["Figma"], niceToHave: [], responsibilities: [], benefits: [], skills: ["Figma", "UX"], workMode: "remoto", seniority: "senior" }
  const ids = []
  for (const [i, t] of ["Diseñador/a de producto senior", "Analista de datos", "UX Researcher para banca digital"].entries()) {
    const [r] = await sql`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, origin, status, created_at) values (${u.id}, ${"https://example.com/jobs/" + i}, ${"https://example.com/jobs/" + i}, ${t}, ${"Acme"}, ${sql.json({ ...offer, title: t })}, ${t + ". Buscamos una persona con experiencia. ".repeat(20)}, 'enlace', 'vigente', now() - ${i * 3 + " days"}::interval) returning id`
    ids.push(r.id)
  }
  const [job] = await sql`select id from public.jobs where status = 'activa' order by posted_at desc nulls last limit 1`
  const browser = await webkit.launch()
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: "dark" })
  const host = new URL(BASE).hostname
  await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
  const STEPS = [
    ["ofertas", "/ofertas"],
    ["ofertas-scroll", "/ofertas", async (p) => { await p.evaluate(() => window.scrollBy(0, 900)); await p.waitForTimeout(600) }],
    ["filtros", "/ofertas", async (p) => { await p.getByRole("button", { name: /^Menú/ }).last().click(); await p.waitForTimeout(700); await p.getByRole("button", { name: /^Filtros/ }).first().click(); await p.waitForTimeout(900) }],
    ["detalle-drawer", "/ofertas", async (p) => { await p.locator("main ul li a[href^=\"/ofertas/\"]").first().click(); await p.waitForTimeout(3500) }],
    ["mas", "/ofertas", async (p) => { await p.getByRole("button", { name: "Menú" }).click(); await p.waitForTimeout(900) }],
    ["guardados", "/ofertas?tab=guardados"],
    ["guardados-drawer", "/ofertas?tab=guardados", async (p) => { await p.waitForTimeout(2500); await p.locator("main ul li a[href^=\"/mis-ofertas/\"], main ul li a[href^=\"/ofertas/\"]").first().click(); await p.waitForTimeout(3500) }],
    ["avisos", "/ofertas?tab=avisos"],
    ["fuentes", "/ofertas?tab=fuentes"],
    ["detalle", `/ofertas/${job?.id}`],
    ["guardada", `/mis-ofertas/${ids[0]}`],
    ["ajustes", "/ajustes"],
    ["cv", "/cv"],
  ].filter(([n]) => !process.env.ONLY || process.env.ONLY.split(",").includes(n))
  for (const [name, path, act] of STEPS) {
    const page = await ctx.newPage()
    await page.goto(BASE + path, { waitUntil: "load", timeout: 60000 }).catch(() => {})
    await page.getByRole("button", { name: "Solo lo necesario" }).click({ timeout: 1500 }).catch(() => {})
    await page.waitForTimeout(2500)
    await page.getByRole("button", { name: "Ahora no" }).click({ timeout: 1200 }).catch(() => {})
    await page.waitForTimeout(400)
    if (act) await act(page).catch((e) => console.log("acción falló", name, e.message.slice(0, 80)))
    const m = await page.evaluate(() => {
      const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0" }
      const ctl = [...document.querySelectorAll("button,a[href],input,select,textarea,[role=button],[role=tab],[role=switch]")].filter(vis)
      const lab = (el) => (el.getAttribute("aria-label") || el.textContent || el.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 28)
      const heights = {}
      for (const el of ctl) { const r = el.getBoundingClientRect(); const k = `${Math.round(r.height)}`; (heights[k] ??= []).push(lab(el)) }
      const fonts = {}
      for (const el of document.querySelectorAll("body *")) { if (!vis(el)) continue; if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue; const cs = getComputedStyle(el); const k = `${Math.round(parseFloat(cs.fontSize))}px/${cs.fontWeight}`; fonts[k] = (fonts[k] ?? 0) + 1 }
      const wide = [...document.querySelectorAll("body *")].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > innerWidth + 1 && getComputedStyle(el).position !== "fixed" && !el.closest(".snap-x") }).slice(0, 6).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 70)} →${Math.round(el.getBoundingClientRect().right)} «${(el.textContent || "").trim().slice(0, 30)}»`)
      const scrollers = [...document.querySelectorAll("*")].filter((el) => el.scrollWidth > el.clientWidth + 1 && ["auto", "scroll"].includes(getComputedStyle(el).overflowX) && !String(el.className).includes("snap-x")).slice(0, 4).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 50)}`)
      return { desborda: wide, scrollHorizontal: scrollers, controles: ctl.length, alturas: Object.fromEntries(Object.entries(heights).map(([k, v]) => [k, v.length + ": " + [...new Set(v)].slice(0, 5).join(" | ")])), letras: fonts, scrollX: document.documentElement.scrollWidth > innerWidth + 1 }
    })
    await page.screenshot({ path: `${OUT}/${name}.png` })
    report.push({ pantalla: name, ...m })
    await page.close()
  }
  await browser.close()
  writeFileSync(`${OUT}/informe.json`, JSON.stringify(report, null, 1))
  for (const r of report) console.log(`\n== ${r.pantalla}: ${r.controles} controles a la vista${r.scrollX ? "  ¡DESBORDE HORIZONTAL!" : ""}\n  alturas:`, JSON.stringify(r.alturas), "\n  letras:", JSON.stringify(r.letras))
} finally {
  await cleanup().catch(() => {})
  await sql.end({ timeout: 2 }).catch(() => {})
}
