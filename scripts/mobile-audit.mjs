// Auditoría móvil en WebKit con un usuario de prueba temporal (Juan lo aprobó el 21-dic-2026). Uso: node --env-file=.env.local scripts/mobile-audit.mjs <carpeta-de-salida>
// Crea el usuario en Supabase Auth, entra con él (enlace mágico, sin Google), captura 375/768/1280 y SIEMPRE lo borra al terminar (las tablas cuelgan de auth.users con cascade).
import { createClient } from "@supabase/supabase-js"
import { createServerClient } from "@supabase/ssr"
import { createHmac, randomUUID } from "node:crypto"
import { mkdirSync, readdirSync, writeFileSync } from "node:fs"
import postgres from "postgres"
import { webkit } from "playwright"

const out = process.argv[2]
mkdirSync(out, { recursive: true })
const BASE = process.env.BASE_URL ?? "http://localhost:3000"
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
const email = `auditoria-movil-${Date.now()}@sooosh.invalid`
let userId = null
const PAGES = (process.env.PAGES ?? "/,/ofertas,/mis-ofertas,/fuentes,/registros,/alertas,/notificaciones,/ajustes,/cv,/historias").split(",")

try {
  const { data: made, error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: "Persona de Prueba" } })
  if (error) throw error
  userId = made.user.id
  const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
  const deviceId = randomUUID()
  const expiresAt = Date.now() + 3_600_000
  await sql`insert into public.profiles (id, name, country, city, role_interests, alerts_seeded) values (${userId}, 'Persona de Prueba', 'CO', 'Bogotá', ${["Diseñador UX/UI", "Analista de datos"]}, true)`
  await sql`insert into public.trusted_devices (id, user_id, remember, label, expires_at) values (${deviceId}, ${userId}, false, 'Auditoría', ${new Date(expiresAt).toISOString()})`
  if (process.env.SEED) {
    // Ofertas guardadas de ejemplo (solo de este usuario temporal; se borran con él).
    const rows = [
      ["Diseñador/a de producto", "Acme", "vigente", "now() + interval '2 days'", null, "now() - interval '1 day'"],
      ["Analista de datos senior con un título muy largo para probar el recorte", "Empresa con un nombre larguísimo S.A.S.", "vigente", "now() + interval '5 days'", null, "now() - interval '3 days'"],
      ["Ingeniero/a de software", "Globex", "finalizada", null, "now() - interval '2 days'", "now() - interval '10 days'"],
      ["UX Researcher", "Initech", "vigente", null, null, "now() - interval '40 days'"],
    ]
    for (const [i, [title, company, status, vt, cd, created]] of rows.entries())
      await sql.unsafe(`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, status, valid_through, closed_detected_at, created_at) values ($1, $2, $2, $3, $4, '{}'::jsonb, 'texto', $5, ${vt ?? "null"}, ${cd ?? "null"}, ${created})`, [userId, `https://ejemplo.com/o/${i}`, title, company, status])
  }
  await sql.end()
  const body = `${deviceId}.${userId}.${expiresAt}.0`
  const device = `${body}.${createHmac("sha256", process.env.AUTH_DEVICE_SECRET).update(body).digest("hex")}`

  const { data: link, error: e2 } = await admin.auth.admin.generateLink({ type: "magiclink", email })
  if (e2) throw e2
  const jar = new Map()
  const ssr = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach((c) => jar.set(c.name, c.value)) } })
  const { error: e3 } = await ssr.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token })
  if (e3) throw e3

  const browser = await webkit.launch()
  const report = []
  for (const w of (process.env.WIDTHS ?? "320,375,768,1280").split(",").map(Number)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: w === 1280 ? 800 : w === 768 ? 1024 : 812 }, isMobile: w < 1280, hasTouch: w < 1280, colorScheme: "dark" })
    const host = new URL(BASE).hostname
    await ctx.addCookies([{ name: "ct_device", value: device, domain: host, path: "/" }, ...[...jar].map(([name, value]) => ({ name, value, domain: host, path: "/" }))])
    const page = await ctx.newPage()
    page.setDefaultTimeout(20000)
    const errs = []
    page.on("console", (m) => m.type() === "error" && errs.push(m.text().slice(0, 140)))
    page.on("pageerror", (e) => errs.push("pageerror " + String(e).slice(0, Number(process.env.ERRLEN ?? 140))))
    for (const path of PAGES) {
      const tag = `${(path === "/" ? "inicio" : path.slice(1).replace(/[\/?=]/g, "_"))}-${w}`
      try {
        const resp = await page.goto(BASE + path, { waitUntil: "load", timeout: 90000 })
        await page.waitForTimeout(Number(process.env.WAIT ?? 2500))
        // PRESS="Control+k" TYPE="guard": se teclea tras cargar (p. ej. la paleta de órdenes).
        if (process.env.PRESS) { await page.keyboard.press(process.env.PRESS); await page.waitForTimeout(800); if (process.env.TYPE) await page.keyboard.type(process.env.TYPE); await page.waitForTimeout(3500) }
        // CLICK="Nombre del botón": se pulsa tras cargar (p. ej. abrir Filtros).
        if (process.env.CLICK) { await page.getByRole("button", process.env.CLICK.startsWith("=") ? { name: process.env.CLICK.slice(1), exact: true } : { name: process.env.CLICK }).first().click().catch(() => console.log("sin botón", process.env.CLICK)); await page.waitForTimeout(Number(process.env.AFTER ?? 1500)) }
        if (process.env.DEBUG) console.log(path, resp?.status(), page.url(), (await page.content()).slice(0, 600).replace(/\s+/g, " "))
        const m = await page.evaluate(() => {
          const de = document.documentElement
          const small = []
          const vw = innerWidth
          const cut = []
          for (const el of document.querySelectorAll("a,button,input,select,textarea,[role=button],[role=tab],[role=switch],[role=checkbox]")) {
            const r = el.getBoundingClientRect(); const cs = getComputedStyle(el)
            if (!r.width || cs.visibility === "hidden" || cs.display === "none") continue
            const label = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.tagName).trim().slice(0, 30)
            if ((r.height < 36 || r.width < 36) && !(el.tagName === "A" && el.closest("p,li") && r.width > 36)) small.push(`${label} ${Math.round(r.width)}x${Math.round(r.height)}`)
            if (r.right > vw + 1 || r.left < -1) cut.push(`${label} [${Math.round(r.left)},${Math.round(r.right)}]`)
          }
          return { url: location.pathname, scrollW: de.scrollWidth, vw, hOverflow: de.scrollWidth > vw + 1, small: small.slice(0, 15), smallCount: small.length, outside: cut.slice(0, 10), text: document.body.innerText.length, h1: document.querySelector("h1,h2")?.textContent?.trim().slice(0, 60) }
        })
        // AXE=1: accesibilidad con axe-core dentro de WebKit (nunca Chromium): contraste, etiquetas, landmarks, objetivos táctiles.
        if (process.env.AXE) {
          const dir = readdirSync("node_modules/.pnpm").find((d) => d.startsWith("axe-core@"))
          await page.addScriptTag({ path: `node_modules/.pnpm/${dir}/node_modules/axe-core/axe.min.js` })
          const v = await page.evaluate(async () => (await axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"] } })).violations.map((x) => `${x.impact} ${x.id}: ${x.nodes.length}× ${x.nodes.slice(0, 2).map((n) => n.target.join(" ")).join(" | ")}`))
          console.log("AXE", tag, v.length ? "\n  " + v.join("\n  ") : "sin violaciones")
        }
        await page.screenshot({ path: `${out}/${tag}.png`, fullPage: false })
        report.push({ tag, ...m, errs: errs.splice(0).slice(0, 4) })
      } catch (e) { report.push({ tag, error: String(e).slice(0, 160) }) }
    }
    await ctx.close()
  }
  await browser.close()
  writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1))
  const fails = report.filter((r) => r.error || r.hOverflow || r.errs?.some((e) => /Hydration/i.test(e)))
  process.exitCode = fails.length ? 1 : 0
  console.log(fails.length ? `FALLAN ${fails.length}: ${fails.map((f) => f.tag).join(", ")}` : "SIN DESBORDES NI ERRORES DE HIDRATACIÓN")
  for (const r of report) console.log(r.tag.padEnd(24), r.error ? "ERROR " + r.error : `${r.url} texto:${r.text} ${r.errs?.join(" | ")} ${r.hOverflow ? "DESBORDE " + r.scrollW + ">" + r.vw : "ok"} pequeños:${r.smallCount} fuera:${r.outside.length}`)
} finally {
  if (userId) { const { error } = await admin.auth.admin.deleteUser(userId); console.log(error ? "NO SE PUDO BORRAR EL USUARIO " + userId + " " + error.message : "usuario de prueba borrado") }
}
