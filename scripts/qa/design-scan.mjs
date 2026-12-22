// QA de diseño: mide cada pantalla (con datos largos) y reporta incoherencias. node --env-file=.env.local scripts/qa/design-scan.mjs  (WIDTHS=375,768,1280  PAGES=...)
import { mkdirSync, writeFileSync } from "node:fs"
import { webkit } from "playwright"
import { makeUser, cleanup, BASE, sql } from "./lib.mjs"

const WIDTHS = (process.env.WIDTHS ?? "375,768,1280").split(",").map(Number)
const OUT = process.env.OUT ?? "docs/QA/design-scan"; mkdirSync(OUT, { recursive: true })
const SCALE = new Set([12, 14, 16, 18, 20, 30, 36]) // text-xs, sm, base, lg, xl, 3xl, 4xl
const LONG = "Diseñador/a de producto senior para plataformas de pagos transfronterizos con equipos distribuidos en Latinoamérica"
let u
const rows = []
try {
  u = await makeUser("diseno")
  const [c1] = await sql`insert into public.collections (user_id, name) values (${u.id}, 'Categoría con nombre muy largo xxxxxxxxx') returning id`
  await sql`insert into public.collections (user_id, name) values (${u.id}, 'Diseño')`
  const offer = { title: LONG, company: "Empresa con un nombre larguísimo S.A.S. de Colombia y Latinoamérica", language: "es", requirements: ["Figma", "Portafolio con casos de estudio reales y medibles"], niceToHave: [], responsibilities: ["Diseñar flujos"], tools: ["Figma", "FigJam"] }
  const ids = []
  for (const [i, t] of [LONG, "Analista de datos", "UX Researcher", "Ingeniero/a de software"].entries()) {
    const [r] = await sql`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, origin, collection_id, note, status, created_at) values (${u.id}, ${"https://example.com/jobs/" + i}, ${"https://example.com/jobs/" + i}, ${t}, ${i === 0 ? offer.company : "Acme"}, ${sql.json({ ...offer, title: t })}, ${t + ". Buscamos una persona con experiencia. ".repeat(20)}, 'enlace', ${i === 0 ? c1.id : null}, ${i === 0 ? "Nota larga ".repeat(20) : null}, ${i === 3 ? "finalizada" : "vigente"}, now() - ${i * 5 + " days"}::interval) returning id`
    ids.push(r.id)
  }
  await sql`insert into public.alerts (user_id, name, filters) values (${u.id}, 'Alerta con un nombre largo para recortar', ${sql.json({ keywords: ["diseñador", "producto"], workModes: ["remoto"] })})`
  await sql`insert into public.notifications (user_id, kind, title, body, href) values (${u.id}, 'empresa_nueva', 'Una empresa que sigues publicó una vacante con un título bastante largo', ${'Cuerpo del aviso '.repeat(8)}, '/ofertas')`
  await sql`insert into public.cvs (user_id, cv, validated_at, is_active, label) values (${u.id}, ${sql.json({ header: { fullName: "Persona de Prueba Con Un Nombre Muy Largo Para Probar", headline: "Product Designer", email: "p@sooosh.invalid", links: [], taglines: [] }, summary: "Resumen. ".repeat(40), experience: [{ company: "Empresa", role: "Rol", startDate: "2020", endDate: "Actual", bullets: ["Logro ".repeat(30)] }], education: [], skills: [{ items: ["Figma", "Investigación"] }], languages: [], projects: [], certifications: [] })}, now(), true, 'CV')`
  const [job] = await sql`select id from public.jobs order by posted_at desc nulls last limit 1`
  const PAGES = (process.env.PAGES ?? `/ofertas,/ofertas?tab=guardados,/ofertas?tab=avisos,/ofertas?tab=fuentes,/ofertas?tab=registros,/ofertas/${job?.id},/mis-ofertas/${ids[0]},/cv,/ajustes,/notificaciones,/historias,/`).split(",")

  const browser = await webkit.launch()
  for (const w of WIDTHS) {
    const coarse = w < 1000
    const ctx = await browser.newContext({ viewport: { width: w, height: coarse ? 812 : 900 }, isMobile: coarse, hasTouch: coarse, colorScheme: "dark" })
    const host = new URL(BASE).hostname
    await ctx.addCookies(u.cookie.split("; ").map((kv) => { const i = kv.indexOf("="); return { name: kv.slice(0, i), value: kv.slice(i + 1), domain: host, path: "/" } }))
    for (const path of PAGES) {
      const page = await ctx.newPage()
      await page.goto(BASE + path, { waitUntil: "load", timeout: 60000 }).catch(() => {})
      await page.getByRole("button", { name: "Solo lo necesario" }).click({ timeout: 1500 }).catch(() => {})
      await page.waitForTimeout(3000)
      const r = await page.evaluate(({ SCALE: SC, coarse }) => {
        const SCALE = new Set(SC)
        const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none" && cs.opacity !== "0" && !el.closest("[aria-hidden=true]") }
        const lab = (el) => (el.getAttribute("aria-label") || el.textContent || el.placeholder || "").trim().replace(/\s+/g, " ").slice(0, 40) || el.tagName.toLowerCase()
        const out = { overflow: [], clipped: [], small: [], fonts: {}, buttonH: {}, inputH: {}, radii: {}, offscreen: [], noalt: 0, tight: [], zero: [] }
        const de = document.documentElement
        if (de.scrollWidth > innerWidth + 1) out.overflow.push(`PÁGINA ${de.scrollWidth}>${innerWidth}`)
        for (const el of document.querySelectorAll("body *")) {
          if (!vis(el)) continue
          const cs = getComputedStyle(el); const rc = el.getBoundingClientRect()
          // Desborde del propio elemento respecto de su contenedor (no scroll intencional).
          const p = el.parentElement
          if (p && cs.position !== "fixed" && cs.position !== "absolute" && !el.closest("[class*=overflow-x-auto],[class*=overflow-auto],[data-slot=scroll-area],[class*=overflow-x-scroll]")) {
            const pr = p.getBoundingClientRect()
            if (pr.width > 0 && (rc.right > pr.right + 1.5 || rc.left < pr.left - 1.5) && rc.width > 4 && getComputedStyle(p).display !== "contents") out.overflow.push(`${el.tagName.toLowerCase()} «${lab(el)}» sobresale ${Math.round(Math.max(rc.right - pr.right, pr.left - rc.left))}px de ${p.tagName.toLowerCase()}`)
          }
          if (rc.right > innerWidth + 1.5 && cs.position !== "fixed" && !el.closest("[class*=overflow-x-auto],[class*=overflow-auto],[data-slot=scroll-area]")) out.offscreen.push(`${el.tagName.toLowerCase()} «${lab(el)}» termina en ${Math.round(rc.right)} > ${innerWidth}`)
          // Texto recortado sin puntos suspensivos (se corta en seco).
          if (el.children.length === 0 && el.textContent.trim() && (cs.overflow === "hidden" || cs.overflowX === "hidden") && el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== "ellipsis" && !cs.webkitLineClamp?.match(/^\d/)) out.clipped.push(`«${lab(el)}» recortado sin «…» (${el.scrollWidth}>${el.clientWidth})`)
          // Letra fuera de la escala (solo en elementos con texto propio).
          if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) { const fs = Math.round(parseFloat(cs.fontSize)); const k = `${fs}px/${cs.fontWeight}`; out.fonts[k] = (out.fonts[k] ?? 0) + 1; if (!SCALE.has(fs)) out.small.push(`tamaño de letra ${fs}px en «${lab(el)}»`) }
          if (el.matches("button,[role=button],a[data-slot=button]") && !el.closest("[role=tablist]")) { const k = `${Math.round(rc.height)}`; (out.buttonH[k] ??= []).push(lab(el)) }
          if (el.matches("input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea,[role=combobox]")) { const k = `${Math.round(rc.height)}`; (out.inputH[k] ??= []).push(lab(el)) }
          if (cs.borderRadius && el.matches("button,input,select,textarea,[data-slot=card],[data-slot=badge]")) { const k = cs.borderRadius.split(" ")[0]; out.radii[k] = (out.radii[k] ?? 0) + 1 }
          if (coarse && el.matches("button,a[href],[role=button],[role=tab],[role=switch],[role=checkbox],input:not([type=hidden]),select") && (rc.height < 43.5 || rc.width < 43.5)) {
            // Con puntero táctil el área de toque se amplía con ::after (inset negativo); si no, es pequeño de verdad.
            const af = getComputedStyle(el, "::after"); const ext = af.content !== "none" && parseFloat(af.height) >= 43.5
            const inLine = el.matches("a") && el.closest("p,li,span") && el.parentElement.textContent.trim().length > el.textContent.trim().length + 4
            if (!ext && !inLine) out.tight.push(`${el.tagName.toLowerCase()} «${lab(el)}» ${Math.round(rc.width)}×${Math.round(rc.height)}`)
          }
          if (el.tagName === "IMG" && !el.alt && el.getAttribute("role") !== "presentation") out.noalt++
        }
        return out
      }, { SCALE: [...SCALE], coarse, w })
      rows.push({ page: path.replace(job?.id ?? "", ":oferta").replace(ids[0], ":guardada"), w, ...r })
      await page.close()
    }
    await ctx.close()
  }
  await browser.close()
} finally {
  await cleanup()
  writeFileSync(`${OUT}/informe.json`, JSON.stringify(rows, null, 1))
  const uniq = (a) => [...new Set(a)]
  for (const r of rows) {
    const lines = [...uniq(r.overflow).slice(0, 6).map((x) => "DESBORDE " + x), ...uniq(r.offscreen).slice(0, 4).map((x) => "FUERA " + x), ...uniq(r.clipped).slice(0, 4).map((x) => "CORTE " + x), ...uniq(r.small).slice(0, 4).map((x) => "LETRA " + x), ...uniq(r.tight).slice(0, 8).map((x) => "TÁCTIL " + x)]
    const bh = Object.entries(r.buttonH).filter(([h]) => +h > 0).map(([h, l]) => `${h}px×${l.length}`).join(" ")
    console.log(`\n[${r.w}] ${r.page}  botones: ${bh}`)
    for (const l of lines) console.log("   " + l)
  }
}
