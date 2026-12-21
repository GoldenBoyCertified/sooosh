import { normalizeSourceUrl } from "@/lib/jobs/url"
import { jobPostingFromPage } from "@/lib/offer/html"
import { readPage, type Opts } from "./detect"
import { jobFromPage } from "./portals/portal"
import type { ExternalJob, FetchResult } from "./types"

/**
 * Páginas de empleo propias (sin sistema con API): qué se puede leer de ellas. Solo datos estructurados (JSON-LD `JobPosting`) de páginas públicas que
 * `robots.txt` permite, identificándonos como SoooshBot (`readPage`).
 */
const JOB_PATH = /\/(jobs?|careers?|empleos?|vacantes?|vacancy|vacancies|positions?|openings?|oportunidades|ofertas?|trabaja[^/]*|o|p)\/[^/?#]{4,}/i
const ASSET = /\.(png|jpe?g|svg|gif|webp|css|js|pdf|ico|woff2?|mp4)([?#]|$)/i

/** Enlaces de la página que parecen una vacante concreta (en el mismo sitio o en un subdominio suyo). */
export function jobLinks(html: string, base: URL): string[] {
  const site = base.hostname.split(".").slice(-2).join(".")
  const out = new Set<string>()
  for (const m of html.matchAll(/href\s*=\s*["']([^"'<>\s]+)["']/gi)) {
    try {
      const u = new URL(m[1].replaceAll("&amp;", "&"), base)
      u.hash = ""
      if (u.protocol !== "https:" && u.protocol !== "http:") continue
      if (!u.hostname.endsWith(site) || ASSET.test(u.pathname) || !JOB_PATH.test(u.pathname)) continue
      if (u.href !== base.href) out.add(u.href)
    } catch {
      /* enlace roto */
    }
  }
  return [...out]
}

const norm = (u: string) => {
  try {
    return normalizeSourceUrl(u).url
  } catch {
    return u
  }
}

/** Los sitios ajenos a los que enlaza (para saber dónde publica de verdad). */
export function externalHosts(html: string, base: URL): string[] {
  const site = base.hostname.split(".").slice(-2).join(".")
  const BOARD = /(linkedin|computrabajo|elempleo|magneto365|hiringroom|peoplepass|buk|factorialhr|zohorecruit|freshteam|applytojob|jazz|personio|jobvite|icims|comeet|pinpointhq|rippling|successfactors|sapsf|oraclecloud|taleo|getonbrd|torre|join\.com|trabajando|hireline|hirehive|jobylon|zoho|typeform|forms\.gle|docs\.google)/i
  const out = new Set<string>()
  for (const m of html.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) {
    const h = m[1].toLowerCase()
    if (!h.endsWith(site) && BOARD.test(h)) out.add(h)
  }
  return [...out]
}

export type CareerInspection = { url: string; jsonLdHere: boolean; links: number; jsonLdLinks: number; external: string[] }

export async function inspectCareers(url: string, opts: Opts = {}, sample = 3): Promise<CareerInspection> {
  const page = await readPage(url, opts)
  const links = jobLinks(page.html, page.url)
  let jsonLdLinks = 0
  for (const link of links.slice(0, sample)) {
    try {
      const p = await readPage(link, opts)
      if (jobPostingFromPage(p.html)?.title) jsonLdLinks++
    } catch {
      /* no se puede leer: no cuenta */
    }
  }
  return { url, jsonLdHere: !!jobPostingFromPage(page.html)?.title, links: links.length, jsonLdLinks, external: externalHosts(page.html, page.url) }
}

export type CareerSite = { name: string; url: string; country?: string }

/**
 * El extractor de páginas propias: de la página de empleo toma los enlaces a vacantes y lee de cada una su JSON-LD. Solo las que no estén guardadas,
 * hasta `perSite` por empresa y con pausa. Van en la fuente `portal:empresas`; nunca se cierran por «no aparecer» (`complete: false`).
 */
export async function fetchCareerPages(sites: CareerSite[], opts: Opts & { known?: Set<string>; perSite?: number; pauseMs?: number } = {}): Promise<FetchResult> {
  const jobs: ExternalJob[] = []
  const notes: string[] = []
  for (const site of sites) {
    try {
      const page = await readPage(site.url, opts)
      const links = jobLinks(page.html, page.url).filter((u) => !opts.known?.has(norm(u))).slice(0, opts.perSite ?? 25)
      let read = 0
      for (const link of links) {
        await new Promise((r) => setTimeout(r, opts.pauseMs ?? 1200))
        const p = await readPage(link, opts).catch(() => null)
        const job = p && jobFromPage({ key: "empresas", country: site.country }, link, p.html)
        if (job) {
          jobs.push({ ...job, company: job.company || site.name, externalId: `${p.url.hostname}${p.url.pathname}` })
          read++
        }
      }
      notes.push(`${site.name}: ${links.length} enlaces, ${read} ofertas leídas`)
    } catch (e) {
      notes.push(`${site.name}: ${(e as Error).message}`)
    }
  }
  return { jobs, complete: false, notes }
}
