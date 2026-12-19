import { classifyRole } from "@/lib/jobs/classify"
import { normalizeSourceUrl } from "@/lib/jobs/url"
import { decodePage } from "@/lib/offer/decode"
import { sleep, type ExternalJob, type FetchResult } from "../types"
import { jobFromPage } from "./portal"
import { isAllowed, loadRobots } from "./robots"

/**
 * Tableros de empleo de empresas que usan Buk (`<empresa>.buk.co/trabaja-con-nosotros`): Nequi, Cotrafa, Ceiba… Cada tablero lista sus vacantes con enlaces
 * `/s/<id>` y cada página de oferta trae JSON-LD `JobPosting`.
 *
 * Identidad (decisión de Juan, 28-nov-2026): el `robots.txt` de Buk solo permite leer ofertas a `Twitterbot` y `LinkedInBot` (para las vistas previas de los enlaces)
 * y cierra todo lo demás. Buk le dijo a Juan que lo mejor es que Sooosh se identifique como Twitterbot. Esta fuente, y SOLO esta, usa ese nombre en su `User-Agent`;
 * lleva además el nuestro dentro para que Buk sepa quién lee. Las demás fuentes siguen siendo `SoooshBot`. Se respeta lo que ese grupo permite
 * (`/s/*`, `/trabaja-con-nosotros`) y se detiene ante 401, 403, 429 o 5xx.
 */
export const BUK_UA = "Twitterbot/1.0 (compatible; SoooshBot/0.1; buscador de ofertas)"
export const BUK_TOKEN = "twitterbot"
const BLOCK = new Set([401, 403, 429, 500, 502, 503, 504])

/** Empresas con tablero en Buk que se leen. Para sumar otra: su subdominio y su país por defecto (el JSON-LD de cada oferta manda). */
export const BUK_TENANTS: { slug: string; name: string; country: string }[] = [
  { slug: "lapipolnequi", name: "Nequi", country: "CO" },
  { slug: "cotrafa", name: "Cotrafa", country: "CO" },
  { slug: "ceiba", name: "Ceiba Software", country: "CO" },
  { slug: "erco", name: "Erco", country: "CO" },
  { slug: "riopailacastilla", name: "Riopaila Castilla", country: "CO" },
  { slug: "mayaguez", name: "Ingenio Mayagüez", country: "CO" },
  { slug: "softersplace", name: "Softer's Place", country: "CO" },
  // Hallados el 29-nov-2026 probando ~370 nombres de empresas colombianas (docs/FUENTES-DE-EMPLEO.md §13).
  { slug: "wompi", name: "Wompi", country: "CO" },
  { slug: "lulobank", name: "Lulo Bank", country: "CO" },
  { slug: "cobre", name: "Cobre", country: "CO" },
  { slug: "coltefinanciera", name: "Coltefinanciera", country: "CO" },
  { slug: "tuya", name: "Inter Rapidísimo", country: "CO" },
  { slug: "finaktiva", name: "Finaktiva", country: "CO" }, // hallada el 19-dic-2026
]

const get = async (url: string, f: typeof fetch) => {
  const res = await f(url, { headers: { "User-Agent": BUK_UA, Accept: "text/html,*/*;q=0.5" }, signal: AbortSignal.timeout(30_000) })
  return { status: res.status, text: res.ok ? decodePage(new Uint8Array(await res.arrayBuffer()), res.headers.get("content-type")) : "" }
}

/** Enlaces `/s/<id>` de las vacantes de un tablero Buk (absolutos, del mismo subdominio). */
export function bukJobLinks(html: string, slug: string): string[] {
  const re = new RegExp(`https://${slug}\\.buk\\.co/s/[A-Za-z0-9]+`, "g")
  return [...new Set(html.match(re) ?? [])]
}

/** «Banco de Talentos» no es una vacante: es un formulario para dejar la hoja de vida. */
const isTalentPool = (title: string) => /^banco de talentos?\b/i.test(title.trim())

export async function fetchBuk(opts: { known?: Set<string>; maxPages?: number; onlyTech?: boolean; techFirst?: boolean; pauseMs?: number; fetchImpl?: typeof fetch; tenants?: typeof BUK_TENANTS } = {}): Promise<FetchResult> {
  const f = opts.fetchImpl ?? fetch
  const notes: string[] = []
  const jobs: ExternalJob[] = []
  let budget = opts.maxPages ?? 100
  for (const t of opts.tenants ?? BUK_TENANTS) {
    const origin = `https://${t.slug}.buk.co`
    const robots = await loadRobots(origin, f, { userAgent: BUK_UA, token: BUK_TOKEN })
    if (robots.blocked) {
      notes.push(`${t.name}: ${robots.reason ?? "no deja leer su robots.txt"}`)
      continue
    }
    if (!isAllowed(robots, "/trabaja-con-nosotros")) {
      notes.push(`${t.name}: su robots.txt no permite leer el tablero`)
      continue
    }
    await sleep(opts.pauseMs ?? 1200)
    const list = await get(`${origin}/trabaja-con-nosotros`, f)
    if (BLOCK.has(list.status)) {
      notes.push(`${t.name} respondió ${list.status} al pedir su tablero: se omitió`)
      continue
    }
    const links = bukJobLinks(list.text, t.slug).filter((u) => !opts.known?.has(norm(u)) && isAllowed(robots, new URL(u).pathname))
    notes.push(`${t.name}: ${bukJobLinks(list.text, t.slug).length} vacantes en el tablero, ${links.length} nuevas`)
    for (const url of links) {
      if (budget <= 0) break
      await sleep(opts.pauseMs ?? 1200)
      const page = await get(url, f)
      if (BLOCK.has(page.status)) {
        notes.push(`${t.name} respondió ${page.status}: se detuvo con ese tablero (no se reintenta)`)
        break
      }
      budget--
      const j = page.text ? jobFromPage({ key: "buk", country: t.country }, url, page.text) : null
      if (!j || isTalentPool(j.title)) continue
      if (opts.onlyTech && !classifyRole({ title: j.title }).tech) continue
      jobs.push(j)
    }
  }
  if (opts.techFirst) jobs.sort((a, b) => Number(classifyRole({ title: b.title }).tech) - Number(classifyRole({ title: a.title }).tech))
  // Solo se leen las ofertas nuevas de cada tablero: no se cierra nada por «no aparecer» (la caducidad de 60 días se encarga de lo viejo).
  return { jobs, complete: false, notes }
}

const norm = (u: string) => {
  try {
    return normalizeSourceUrl(u).url
  } catch {
    return u
  }
}
