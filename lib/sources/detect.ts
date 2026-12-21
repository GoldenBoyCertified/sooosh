import { assertPublic, defaultLookup, OfferError, parseOfferUrl, readCapped, type Lookup } from "@/lib/offer/fetch-url"
import { isTechFamily } from "@/lib/jobs/classify"
import { fetchBreezy } from "./adapters/breezy"
import { fetchTeamtailor } from "./adapters/teamtailor"
import { fetchAshby } from "./adapters/ashby"
import { fetchBambooHR } from "./adapters/bamboohr"
import { fetchGem } from "./adapters/gem"
import { fetchGreenhouse } from "./adapters/greenhouse"
import { fetchLever } from "./adapters/lever"
import { fetchPersonio } from "./adapters/personio"
import { fetchRecruitee } from "./adapters/recruitee"
import { fetchSmartRecruiters } from "./adapters/smartrecruiters"
import { fetchWorkable } from "./adapters/workable"
import { fetchWorkday } from "./adapters/workday"
import type { Ats } from "./companies"
import { companyFromLink } from "./learn"
import { externalToDraft } from "./normalize"
import { platformMessage, platformOf } from "./platforms"
import { isAllowed, loadRobots } from "./portals/robots"
import type { FetchResult } from "./types"

/** Dada la página de empleo de una empresa, averigua qué sistema de selección usa y cuántas vacantes del sector tiene. */
export type Board = { ats: Ats; token: string }
export type Detected = Board & { name: string; total: number; sector: number; samples: string[] }
export type Opts = { fetchImpl?: typeof fetch; lookup?: Lookup }

/** Para reconocer un tablero basta una muestra: Workday trae miles de vacantes y pide el detalle de cada una (con límites estrictos), así que aquí se leen pocas. */
const SAMPLE = { maxList: 200, maxDetails: 15 }
const FETCHERS: Partial<Record<Ats, (token: string, company: string | undefined, o: Opts & { maxList?: number; maxDetails?: number }) => Promise<FetchResult>>> = {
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
  workday: fetchWorkday,
  gem: fetchGem,
}

/**
 * Un enlace de Workday → su tablero. SOLO se usa al agregar una fuente a mano (`detectBoard`), no en `parseAtsUrl`: así la app no aprende sola cada empresa de Workday que aparece en un enlace
 * de postulación (son tableros pesados, con límites estrictos). `{empresa}.wdN.myworkdayjobs.com/[idioma/]{sitio}/…` o su API `/wday/cxs/{empresa}/{sitio}/…`; el token es `empresa.wdN.Sitio`.
 */
export function workdayBoard(raw: string): Board | null {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  const host = u.hostname.toLowerCase()
  if (!/^[a-z0-9-]+\.wd\d+\.myworkdayjobs\.com$/.test(host)) return null
  const seg = u.pathname.split("/").filter(Boolean)
  const [tenant, wd] = host.split(".")
  const rest = seg[0] === "wday" ? seg.slice(3) : seg[0] && /^[a-z]{2}([-_][A-Za-z]{2})?$/.test(seg[0]) ? seg.slice(1) : seg
  const site = rest[0]
  return site && /^[A-Za-z0-9_-]+$/.test(site) ? { ats: "workday", token: `${tenant}.${wd}.${site}` } : null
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

export async function readPage(raw: string, opts: Opts): Promise<{ html: string; url: URL }> {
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
  const direct = companyFromLink(address) ?? workdayBoard(address)
  // Un sistema que reconocemos por la dirección pero que no sabemos leer (o que bloquea la lectura): se dice cuál es y por qué, sin abrir la página.
  const known = direct ? null : platformOf(address)
  if (known && known.status !== "readable") throw new OfferError("unreachable", platformMessage(known))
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
    const result = await fetcher(b.token, name, { fetchImpl: opts.fetchImpl, ...(b.ats === "workday" ? SAMPLE : {}) }).catch(() => null)
    if (!result?.jobs.length) continue
    const sector = result.jobs.map((j) => externalToDraft(j)?.draft).filter((d) => !!d && isTechFamily(d.roleFamily))
    const found: Detected = { ...b, name: name ?? result.jobs[0].company ?? b.token, total: result.jobs.length, sector: sector.length, samples: [...new Set(sector.map((d) => d!.title))].slice(0, 3) }
    if (!best || found.sector > best.sector) best = found
  }
  // Un tablero de Workday que se reconoció pero no responde: casi siempre es una protección contra lectura automática (p. ej. un desafío de Cloudflare). Se dice claro y no se intenta saltar.
  if (!best && direct?.ats === "workday") throw new OfferError("unreachable", "Reconocimos que es un tablero de Workday, pero no deja que la app lo lea (tiene una protección contra lectura automática o no respondió). Pega el enlace de cada oferta para agregarlas una a una.")
  return best
}
