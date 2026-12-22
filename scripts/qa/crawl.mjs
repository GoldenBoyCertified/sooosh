// QA de experiencia: entra con un usuario de prueba con DATOS REALISTAS y pulsa cada botón y enlace de cada pantalla (WebKit), en móvil y escritorio.
// Registra: errores de consola, peticiones que fallan (4xx/5xx), botones que no hacen nada, botones sin nombre, avisos de error, 404, desbordes tras pulsar.
//   node --env-file=.env.local scripts/qa/crawl.mjs   (PAGES=/ofertas,/ajustes  WIDTHS=375,1280  MAXCLICKS=60  OUT=docs/QA/crawl)
import { mkdirSync, writeFileSync } from "node:fs"
import { webkit } from "playwright"
import { makeUser, cleanup, sql, BASE } from "./lib.mjs"

const PAGES = (process.env.PAGES ?? "/ofertas,/ofertas?tab=guardados,/ofertas?tab=avisos,/ofertas?tab=fuentes,/ofertas?tab=registros,/cv,/ajustes,/mis-ofertas,/notificaciones,/historias,/").split(",")
const WIDTHS = (process.env.WIDTHS ?? "375,1280").split(",").map(Number)
const MAXCLICKS = Number(process.env.MAXCLICKS ?? 70)
const OUT = process.env.OUT ?? "docs/QA/crawl"
// Acciones que cerrarían la sesión o borrarían la cuenta: no se pulsan (se prueban a mano).
const SKIP = /cerrar sesi|salir|eliminar (mi )?cuenta|borrar (mi )?cuenta|descargar|exportar|cancelar suscrip/i
mkdirSync(OUT, { recursive: true })

const CV = { header: { fullName: "Persona de Prueba", headline: "Product Designer", email: "prueba@sooosh.invalid", phone: "+57 300 000 0000", location: "Bogotá, Colombia", links: [{ label: "Portafolio", url: "persona.example.com" }], taglines: ["UX Research", "Design Systems"] }, summary: "Diseñadora de producto con 6 años de experiencia.", experience: [{ company: "Empresa Ejemplo", role: "Product Designer", startDate: "2021", endDate: "Actual", bullets: ["Lideré el rediseño del flujo de registro.", "Creé un sistema de diseño usado por 4 equipos."] }, { company: "Otra Empresa", role: "UX Designer", startDate: "2018", endDate: "2021", bullets: ["Investigación con usuarios."] }], education: [{ institution: "Universidad Ejemplo", degree: "Diseño", startDate: "2013", endDate: "2017", details: [] }], skills: [{ category: "Diseño", items: ["Figma", "Investigación", "Prototipado"] }], languages: [{ name: "Español", level: "Nativo" }, { name: "Inglés", level: "C1" }], projects: [], certifications: [] }
const mkOffer = (title, company) => ({ title, company, language: "es", yearsExperience: 3, requirements: ["Figma", "Portafolio"], niceToHave: [], responsibilities: ["Diseñar flujos"], tools: ["Figma"] })

let user
const findings = []
const add = (page, w, kind, detail) => { findings.push({ page, w, kind, detail }); console.log(`[${w}] ${page} · ${kind}: ${detail}`) }

try {
  user = await makeUser("crawl")
  const id = user.id
  await sql`insert into public.cvs (user_id, cv, validated_at, is_active, label) values (${id}, ${sql.json(CV)}, now(), true, 'CV de prueba')`
  await sql`update public.profiles set resume = ${sql.json({ fullName: "Persona de Prueba", title: "Product Designer", email: "prueba@sooosh.invalid" })} where id = ${id}`
  const [c1] = await sql`insert into public.collections (user_id, name) values (${id}, 'Diseño') returning id`
  await sql`insert into public.collections (user_id, name) values (${id}, 'Categoría con nombre muy largo xxxxxxxxx')`
  const rows = [
    ["Product Designer Sr", "Acme", "https://example.com/jobs/1", "vigente", "now() - interval '1 day'", c1.id, "Llamar el lunes"],
    ["Analista de datos con un título larguísimo para probar el recorte de textos en tarjetas y detalles", "Empresa con un nombre larguísimo S.A.S. de Colombia", "https://example.com/jobs/2", "vigente", "now() - interval '3 days'", null, null],
    ["Ingeniero/a de software", "Globex", "https://example.com/jobs/3", "finalizada", "now() - interval '12 days'", null, null],
    ["UX Researcher", "Initech", "https://www.linkedin.com/feed/update/urn:li:activity:7540784626227217618/", "vigente", "now() - interval '9 days'", null, null],
  ]
  for (const [t, c, u, st, created, col, note] of rows)
    await sql.unsafe(`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, status, created_at, posted_at, collection_id, note, origin) values ($1,$2,$2,$3,$4,$5::jsonb,$6,$7,${created},${created},$8,$9,'enlace')`, [id, u, t, c, JSON.stringify(mkOffer(t, c)), `${t} en ${c}. Buscamos a alguien con experiencia en ${t}.`, st, col, note])
  await sql`insert into public.alerts (user_id, name, filters) values (${id}, 'Diseño remoto', ${sql.json({ country: "CO", mode: "remoto" })})`
  await sql`insert into public.notifications (user_id, kind, title, body, href) values (${id}, 'oferta_nueva', 'Nuevas ofertas en «Diseño remoto»', '3 ofertas nuevas', '/ofertas'), (${id}, 'oferta_cerrada', 'Una oferta guardada ya cerró', 'Ingeniero — Globex', '/mis-ofertas')`.catch(async () => {
    await sql`insert into public.notifications (user_id, kind, title, body, href) values (${id}, 'empresa_nueva', 'Una empresa que sigues publicó', 'Acme', '/ofertas')`
  })

  const browser = await webkit.launch()
  for (const w of WIDTHS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w >= 1000 ? 800 : 812 }, isMobile: w < 1000, hasTouch: w < 1000, colorScheme: "dark" })
    const host = new URL(BASE).hostname
    await ctx.addCookies(user.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
    for (const path of PAGES) {
      const page = await ctx.newPage()
      page.setDefaultTimeout(8000)
      let current = path
      const noise = (s) => /Download the React DevTools|\[Fast Refresh\]|__nextjs_original-stack|Failed to load resource.*(favicon|_next\/image)|Load failed|access control checks|cancelled|aborted/i.test(s)
      page.on("console", (m) => m.type() === "error" && !noise(m.text()) && add(current, w, "consola", m.text().slice(0, 200)))
      page.on("pageerror", (e) => !noise(String(e)) && add(current, w, "error de página", String(e).slice(0, 200)))
      page.on("response", (r) => { const s = r.status(); const u = new URL(r.url()); if (s >= 400 && u.origin === BASE && !/__nextjs|\.hot-update/.test(u.pathname)) add(current, w, `HTTP ${s}`, `${r.request().method()} ${u.pathname}${u.search.slice(0, 60)}`) })
      const open = async () => {
        await page.goto(BASE + path, { waitUntil: "load", timeout: 60000 }).catch((e) => !/interrupted by another navigation/.test(String(e)) && add(path, w, "carga", String(e).slice(0, 120)))
        await page.waitForTimeout(2500)
      }
      await open()
      if (/no encontrada|404/i.test((await page.title()) + (await page.locator("h1").first().textContent({ timeout: 1500 }).catch(() => "")))) add(path, w, "404", "la pantalla no existe")
      if (page.url().includes("/login")) { add(path, w, "sesión", "redirigió a login"); await page.close(); continue }
      // Botones/enlaces sin nombre accesible y desbordes de la pantalla recién cargada.
      const sweep = async (where) => {
        const r = await page.evaluate(() => {
          const bad = []
          for (const el of document.querySelectorAll("button,a[href],[role=button],[role=tab],[role=switch],[role=checkbox],input:not([type=hidden]),select,textarea")) {
            const cs = getComputedStyle(el); const rc = el.getBoundingClientRect()
            if (!rc.width || cs.visibility === "hidden" || cs.display === "none") continue
            const name = (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || el.textContent || el.getAttribute("title") || el.getAttribute("placeholder") || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent) || el.closest("label")?.textContent || "").trim()
            if (!name) bad.push(el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(" ").slice(0, 3).join(".") : ""))
          }
          const de = document.documentElement
          const wide = []
          for (const el of document.querySelectorAll("body *")) { const r = el.getBoundingClientRect(); if (r.width && (r.right > innerWidth + 1) && getComputedStyle(el).position !== "fixed" && !el.closest("[data-slot=carousel],[class*=overflow-x-auto]")) { wide.push((el.className?.toString() ?? "").slice(0, 50)); if (wide.length > 3) break } }
          return { bad: bad.slice(0, 8), hOverflow: de.scrollWidth > innerWidth + 1, scrollW: de.scrollWidth, wide }
        })
        for (const b of r.bad) add(path, w, "sin nombre", `${where}: ${b}`)
        if (r.hOverflow) add(path, w, "desborde", `${where}: ancho ${r.scrollW} > ${w} · ${r.wide.join(" | ")}`)
      }
      await sweep("al cargar")
      // Lista de elementos pulsables (con una huella para reconocerlos tras recargar).
      const items = await page.evaluate((skip) => {
        const re = new RegExp(skip, "i")
        const out = []; const seen = new Map()
        let i = 0
        for (const el of document.querySelectorAll("button,a[href],[role=tab],[role=switch],[role=checkbox],[role=menuitem],summary")) {
          const cs = getComputedStyle(el); const r = el.getBoundingClientRect()
          if (!r.width || !r.height || cs.visibility === "hidden" || cs.display === "none" || el.disabled || el.getAttribute("aria-disabled") === "true") continue
          const name = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 60)
          if (re.test(name)) continue
          const href = el.getAttribute("href") || ""
          if (/^(mailto:|tel:|javascript:)/.test(href) || el.getAttribute("target") === "_blank" || (/^https?:/.test(href) && !href.startsWith(location.origin))) continue
          const list = el.closest("li,[role=listitem]"); const key = el.tagName + "|" + (list ? "L" : name)
          const n = (seen.get(key) ?? 0) + 1; seen.set(key, n)
          if (list && n > 3) continue // en listas largas, las 3 primeras bastan
          el.setAttribute("data-qa", String(i)); out.push({ i, name, tag: el.tagName.toLowerCase(), href }); i++
        }
        return out
      }, SKIP.source)

      for (const it of items.slice(0, MAXCLICKS)) {

        const loc = page.locator(`[data-qa="${it.i}"]`).first()
        if (!(await loc.count())) { await open(); continue }
        const before = await page.evaluate(() => ({ url: location.pathname + location.search, html: document.body.innerText.length, dialogs: document.querySelectorAll("[role=dialog],[role=menu],[data-slot=drawer-popup],[data-slot=dialog-content]").length }))
        current = `${path} ▸ ${it.tag} «${it.name}»`
        const failsBefore = findings.length
        try {
          await loc.scrollIntoViewIfNeeded({ timeout: 2000 })
          await loc.click({ timeout: 3000, force: false })
        } catch (e) { add(current, w, "no se pudo pulsar", String(e).split("\n")[0].slice(0, 120)); continue }
        await page.waitForTimeout(900)
        const after = await page.evaluate(() => ({ url: location.pathname + location.search, html: document.body.innerText.length, dialogs: document.querySelectorAll("[role=dialog],[role=menu],[data-slot=drawer-popup],[data-slot=dialog-content]").length, toasts: [...document.querySelectorAll("[data-sonner-toast]")].map((t) => t.textContent.trim().slice(0, 140)) }))
        for (const t of after.toasts) if (/no se pudo|error|no pudimos|falló|inténtalo/i.test(t)) add(current, w, "aviso de error", t)
        const changed = before.url !== after.url || Math.abs(before.html - after.html) > 3 || before.dialogs !== after.dialogs || after.toasts.length > 0
        if (!changed && findings.length === failsBefore && it.tag !== "a") add(current, w, "botón sin efecto visible", "no cambió la pantalla, no abrió nada ni avisó")
        if (after.dialogs > before.dialogs) { await sweep(`tras «${it.name}»`); await page.keyboard.press("Escape").catch(() => {}); await page.waitForTimeout(400); const still = await page.evaluate(() => document.querySelectorAll("[role=dialog][data-open],[data-slot=drawer-popup][data-open],[data-slot=dialog-content][data-open]").length); if (still) add(current, w, "no cierra con Escape", "el panel sigue abierto") }
        if (after.url !== before.url) {
          if (/404|no encontrada/i.test(await page.title())) add(current, w, "404", `→ ${after.url}`)
          await sweep(`en ${after.url}`)
          await open()
        }
      }
      add(path, w, "resumen", `${items.length} pulsables, ${Math.min(items.length, MAXCLICKS)} pulsados`)
      await page.screenshot({ path: `${OUT}/${path.replace(/[\/?=]/g, "_") || "inicio"}-${w}.png` }).catch(() => {})
      await page.close()
    }
    await ctx.close()
  }
  await browser.close()
} finally {
  await cleanup()
  writeFileSync(`${OUT}/hallazgos.json`, JSON.stringify(findings, null, 1))
  const real = findings.filter((f) => f.kind !== "resumen")
  console.log(`\nHALLAZGOS: ${real.length}`)
  const byKind = {}
  for (const f of real) byKind[f.kind] = (byKind[f.kind] ?? 0) + 1
  console.log(byKind)
}
