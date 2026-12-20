import { assertPublic, defaultLookup, OfferError, parseOfferUrl, readCapped, type Lookup } from "@/lib/offer/fetch-url"
import { isTechFamily } from "@/lib/jobs/classify"
import { fetchBreezy } from "./adapters/breezy"
import { fetchTeamtailor } from "./adapters/teamtailor"
import { fetchAshby } from "./adapters/ashby"
import { fetchBambooHR } from "./adapters/bamboohr"
import { fetchGreenhouse } from "./adapters/greenhouse"
import { fetchLever } from "./adapters/lever"
import { fetchPersonio } from "./adapters/personio"
import { fetchRecruitee } from "./adapters/recruitee"
import { fetchSmartRecruiters } from "./adapters/smartrecruiters"
import { fetchWorkable } from "./adapters/workable"
import type { Ats } from "./companies"
import { companyFromLink } from "./learn"
import { externalToDraft } from "./normalize"
import { isAllowed, loadRobots } from "./portals/robots"
import type { FetchResult } from "./types"

/** Dada la página de empleo de una empresa, averigua qué sistema de selección usa y cuántas vacantes del sector tiene. */
export type Board = { ats: Ats; token: string }
export type Detected = Board & { name: string; total: number; sector: number; samples: string[] }
type Opts = { fetchImpl?: typeof fetch; lookup?: Lookup }

const FETCHERS: Partial<Record<Ats, (token: string, company: string | undefined, o: Opts) => Promise<FetchResult>>> = {
  greenhouse: fetchGreenhouse,
  lever: fetchLever,
  ashby: fetchAshby,
  workable: fetchWorkable,
  recruitee: fetchRecruitee,
  smartrecruiters: fetchSmartRecruiters,
  personio: fetchPersonio,
  bamboohr: fetchBambooHR,
  teamtailor: fetchTeamtailor,
  breezy: fetchBreezy,
}

/** Los tableros que menciona el código de una página: enlaces, iframes y widgets incrustados. */
export function boardsInHtml(html: string): Board[] {
  const found = new Map<string, Board>()
  const add = (b: Board | null) => b && found.set(`${b.ats}:${b.token.toLowerCase()}`, b)
  const text = html.replaceAll("\\/", "/")
  // Widgets que no llevan el nombre en la ruta: Greenhouse (`?for=`) y Workable (número de cuenta).
  for (const m of text.matchAll(/greenhouse\.io\/embed\/job_(?:board|app)(?:\/js)?\?(?:[^"'\s<>]*?&(?:amp;)?)?for=([\w-]+)/g)) add({ ats: "greenhouse", token: m[1] })
  for (const m of text.matchAll(/whr_embed\(\s*(\d{3,12})/g)) add({ ats: "workable", token: m[1] })
  for (const m of text.matchAll(/https?:\/\/[^"'\s<>)]+/g)) if (!/\/(assets|embed)\b/.test(m[0])) add(companyFromLink(m[0]))
  return [...found.values()]
}

async function readPage(raw: string, opts: Opts): Promise<{ html: string; url: URL }> {
  const doFetch = opts.fetchImpl ?? fetch
  const lookup = opts.lookup ?? defaultLookup
  let url = parseOfferUrl(raw)
  // Redirecciones a mano: cada destino se comprueba (ni red local ni lo que el sitio prohíbe a los robots).
  for (let hop = 0; hop < 5; hop++) {
    await assertPublic(url, lookup)
    const robots = await loadRobots(url.origin, doFetch)
    if (!isAllowed(robots, url.pathname + url.search)) throw new OfferError("blocked_host", "Ese sitio no permite que la app lea la página.")
    let res: Response
    try {
      res = await doFetch(url, { redirect: "manual", signal: AbortSignal.timeout(15_000), headers: { "User-Agent": "SoooshBot/0.1 (buscador de ofertas; lectura de paginas publicas)", Accept: "text/html" } })
    } catch {
      throw new OfferError("unreachable", "No pudimos abrir esa página. Revisa la dirección.")
    }
    const loc = res.headers.get("location")
    if (res.status >= 300 && res.status < 400 && loc) {
      url = parseOfferUrl(new URL(loc, url).toString())
      continue
    }
    if (!res.ok) throw new OfferError("unreachable", `Esa página respondió ${res.status}. Revisa la dirección.`)
    return { html: await readCapped(res), url }
  }
  throw new OfferError("unreachable", "Esa dirección redirige demasiadas veces.")
}

const nameFrom = (html: string, url: URL) => {
  const og = html.match(/<meta[^>]+property=["']og:site_name["'][^>]+content=["']([^"'<>]{2,60})["']/i)?.[1]
  const host = url.hostname.replace(/^(www|careers|jobs|talento)\./, "").split(".")[0]
  return og?.trim() || host.charAt(0).toUpperCase() + host.slice(1)
}

/** `null` = no se reconoció una plataforma (o el tablero no responde). Entre varios candidatos gana el que más vacantes del sector tiene. */
export async function detectBoard(raw: string, opts: Opts = {}): Promise<Detected | null> {
  const address = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`
  const direct = companyFromLink(address)
  let boards = direct ? [direct] : []
  let name: string | undefined
  if (!direct) {
    const page = await readPage(address, opts)
    boards = boardsInHtml(page.html)
    name = nameFrom(page.html, page.url)
  }
  let best: Detected | null = null
  for (const b of boards.slice(0, 4)) {
    const fetcher = FETCHERS[b.ats]
    if (!fetcher) continue
    const result = await fetcher(b.token, name, { fetchImpl: opts.fetchImpl }).catch(() => null)
    if (!result?.jobs.length) continue
    const sector = result.jobs.map((j) => externalToDraft(j)?.draft).filter((d) => !!d && isTechFamily(d.roleFamily))
    const found: Detected = { ...b, name: name ?? result.jobs[0].company ?? b.token, total: result.jobs.length, sector: sector.length, samples: [...new Set(sector.map((d) => d!.title))].slice(0, 3) }
    if (!best || found.sector > best.sector) best = found
  }
  return best
}
