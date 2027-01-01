import { classifyRole } from "@/lib/jobs/classify"
import type { WorkMode } from "@/lib/jobs/draft"
import { detectEmploymentType } from "@/lib/jobs/draft"
import { namesForeignCountry } from "@/lib/jobs/geo"
import { normalizeSourceUrl } from "@/lib/jobs/url"
import { decodePage } from "@/lib/offer/decode"
import { jobPostingFromPage } from "@/lib/offer/html"
import { htmlToLines } from "../text"
import { SOURCE_HEADERS, sleep, type ExternalJob, type FetchResult } from "../types"
import { isAllowed, loadRobots, type Robots } from "./robots"
import { parseSitemap } from "./sitemap"

/**
 * Portales de empleo SIN API pública (Fase L4, decisión de Juan del 19-nov-2026; él asume la responsabilidad de usarlos).
 * Reglas que este lector cumple SIEMPRE:
 *  1. Lee el robots.txt y no entra a lo que prohíbe; si el sitio ni siquiera deja leer su robots.txt (403…), no entra.
 *  2. Se identifica como SoooshBot; no finge ser un navegador.
 *  3. Solo páginas públicas (las del sitemap que el propio sitio publica), una por vez y con pausa.
 *  4. Si el sitio responde 401, 403, 429 o 5xx, se DETIENE (no reintenta ni rodea el bloqueo).
 *  5. Solo lee los datos estructurados que la página publica para buscadores (JSON-LD `JobPosting`); no extrae nada más.
 *  6. Cada oferta enlaza al original (el botón «Postular» lleva al sitio del portal).
 */
export type PortalConfig = {
  key: string
  name: string
  origin: string
  /** país del portal (ISO; omitido si el portal es de varios países): lugar por defecto cuando la oferta no declara uno, para que el detector no lo adivine del texto («empresa mexicana» en una oferta de España) */
  country?: string
  /** `all` = todos los cargos (los de tecnología se leen primero); `tech` (por defecto) = solo tecnología. Desde el 19-dic-2026 la app es solo del sector y todos los portales van en `tech`. */
  scope?: "tech" | "all"
  /** sitemaps de las ofertas (si el robots.txt lista otros, se ignoran: aquí se elige cuáles) */
  sitemaps: string[]
  /** índice de sitemaps: solo se siguen los hijos cuyo nombre cumpla esto */
  childFilter?: RegExp
  /** la dirección es de una oferta (y no de otra cosa) */
  jobUrl: RegExp
  /** país de la oferta según su dirección (portales de varios países que lo ponen en la ruta: `/co/`, `/mx/`…); manda sobre `country` cuando la oferta no declara lugar */
  countryFromUrl?: (url: string) => string | undefined
  /** páginas por corrida (por defecto 100): los portales con mucho atraso de ofertas nuevas leen más, siempre con la misma pausa entre peticiones */
  maxPages?: number
  /** el cargo, sacado de la dirección (los portales ponen el título en el enlace): sirve para elegir cuáles leer sin descargarlas todas */
  titleFromUrl: (url: string) => string
}

export const CHILETRABAJOS: PortalConfig = {
  key: "chiletrabajos",
  name: "Chiletrabajos",
  origin: "https://www.chiletrabajos.cl",
  country: "CL",
  sitemaps: ["https://www.chiletrabajos.cl/sitemap.xml"],
  maxPages: 250,
  jobUrl: /\/trabajo\/[^/]+-\d+$/,
  titleFromUrl: (u) => decodeURIComponent(u.split("/").pop() ?? "").replace(/-\d+$/, "").replace(/-/g, " "),
}

export const TRABAJANDO: PortalConfig = {
  key: "trabajando",
  name: "Trabajando.cl",
  origin: "https://www.trabajando.cl",
  country: "CL",
  sitemaps: ["https://www.trabajando.cl/sitemap.xml"],
  childFilter: /sitemap-ofertas/i,
  jobUrl: /\/trabajo\/\d+-[^/]+$/,
  titleFromUrl: (u) => decodeURIComponent(u.split("/").pop() ?? "").replace(/^\d+-/, "").replace(/-/g, " "),
}

/**
 * Magneto365 (Colombia, 3.º portal por tráfico). Su robots.txt permite todo para bots genéricos (salvo `/*?` y `/manager`) y publica un sitemap de ofertas
 * (`sitemaps.magneto365.com`, ≈ 38 mil avisos con fecha) y un `llms.txt`; cada oferta trae JSON-LD `JobPosting` completo. Medido el 28-nov-2026
 * (docs/FUENTES-DE-EMPLEO.md). Juan: los portales le confirmaron que se pueden consumir sus ofertas por medios tecnológicos.
 */
export const MAGNETO: PortalConfig = {
  key: "magneto",
  name: "Magneto365",
  origin: "https://www.magneto365.com",
  country: "CO",
  sitemaps: ["https://sitemaps.magneto365.com/sitemap-jobs.xml"],
  // Todos los países que publica (Colombia ≈ 99 %; también Honduras, México, Guatemala, Perú…): el país sale de la ruta. Antes solo `/co/` y ~440 avisos de los demás nunca se abrían (30-dic-2026).
  jobUrl: /\/[a-z]{2}\/empleos\/[^/?]+-\d+$/,
  countryFromUrl: (u) => u.match(/magneto365\.com\/([a-z]{2})\/empleos\//)?.[1]?.toUpperCase(),
  maxPages: 250,
  titleFromUrl: (u) => decodeURIComponent(u.split("/").pop() ?? "").replace(/-\d+$/, "").replace(/-/g, " "),
}

/** Gallito Trabajo (Uruguay): robots.txt abierto, sitemap con ~860 avisos y JSON-LD completo (medido el 28-nov-2026). Términos de uso sin cláusulas sobre lectura automática. */
export const GALLITO: PortalConfig = {
  key: "gallito",
  name: "Gallito Trabajo",
  origin: "https://trabajo.gallito.com.uy",
  country: "UY",
  sitemaps: ["https://trabajo.gallito.com.uy/sitemap.xml"],
  jobUrl: /\/anuncio\/[^/?]+$/,
  titleFromUrl: (u) => decodeURIComponent(u.split("/").pop() ?? "").replace(/-[a-z0-9]{5}$/, "").replace(/-/g, " "),
}

/**
 * Infoempleo (España). Su robots.txt solo prohíbe filtros y áreas privadas; el sitemap `sitemap-ofertas-activas.xml` lista ~8.800 avisos y cada oferta trae JSON-LD
 * completo (medido el 28-nov-2026). Su aviso legal exige autorización para reproducir los contenidos: **Juan la obtuvo el 28-nov-2026** (confirmación de la plataforma,
 * dicha por él; conviene archivar el mensaje en docs/).
 */
export const INFOEMPLEO: PortalConfig = {
  key: "infoempleo",
  name: "Infoempleo",
  origin: "https://www.infoempleo.com",
  country: "ES",
  sitemaps: ["https://www.infoempleo.com/sitemap-index.xml"],
  childFilter: /sitemap-ofertas-activas/i,
  jobUrl: /\/ofertasdetrabajo\/[^/]+\/[^/]+\/\d+\/?$/,
  titleFromUrl: (u) => decodeURIComponent(u.split("/ofertasdetrabajo/")[1]?.split("/")[0] ?? "").replace(/-/g, " "),
}

/**
 * Luk (takealuk.com), el portal de empleos de Buk para Colombia, México, Chile, Perú y Brasil. Su robots.txt permite a los bots genéricos todo salvo áreas privadas;
 * el sitemap lista ~4.360 ofertas con fecha y cada una trae JSON-LD completo con país, vigencia y descripción (10 de 10 comprobadas el 28-nov-2026). Es de varios
 * países, así que NO declara país por defecto: lo da el JSON-LD de cada oferta. Buk además confirmó a Juan (28-nov-2026) que SoooshBot puede leer ofertas.
 */
export const LUK: PortalConfig = {
  key: "luk",
  name: "Luk (Buk)",
  origin: "https://www.takealuk.com",
  sitemaps: ["https://www.takealuk.com/sitemap.xml"],
  maxPages: 150,
  jobUrl: /\/job_offers\/[^/?]+$/,
  titleFromUrl: (u) => decodeURIComponent(u.split("/").pop() ?? "").replace(/-/g, " "),
}

/**
 * Hireline (México), portal de empleo de tecnología. Revisado el 19-dic-2026: no publica condiciones de uso (solo un aviso de privacidad sobre los datos de sus usuarios);
 * su robots.txt permite las páginas de oferta (prohíbe `/api/v1/*`, que no se usa), tiene un sitemap solo de ofertas (~300 en México) y cada una trae JSON-LD `JobPosting`.
 * Si piden que se deje de leer, se pausa en el catálogo de fuentes.
 */
export const HIRELINE: PortalConfig = {
  key: "hireline",
  name: "Hireline",
  origin: "https://hireline.io",
  country: "MX",
  sitemaps: ["https://hireline.io/mx/sitemap_ofertas.xml"],
  jobUrl: /\/mx\/empleos\/[^/?]+\/\d+$/,
  titleFromUrl: (u) => decodeURIComponent(u.split("/").at(-2) ?? "").replace(/-/g, " "),
}

export const PORTALS: PortalConfig[] = [CHILETRABAJOS, TRABAJANDO, MAGNETO, GALLITO, INFOEMPLEO, LUK, HIRELINE]

/** Fallos seguidos de páginas sueltas tras los cuales un portal se detiene (y devuelve lo que ya leyó). */
export const PORTAL_MAX_FAILS = 5
const BLOCK = new Set([401, 403, 429, 500, 502, 503, 504])
const WORK: Record<string, WorkMode> = { TELECOMMUTE: "remoto" }

export type PortalOptions = {
  /** direcciones ya guardadas (se leen primero las nuevas) */
  known?: Set<string>
  /** máximo de páginas a descargar por corrida */
  maxPages?: number
  /** solo cargos de tecnología según el título de la dirección (la mayoría de los avisos no lo son) */
  onlyTech?: boolean
  /** con todos los cargos: los de tecnología van primero dentro del tope de páginas */
  techFirst?: boolean
  /** con `onlyTech`: cuántos avisos de título dudoso (el título no dice nada, pero tampoco es de otra área) se abren igual para decidir con la oferta delante; el resto se descarta por título */
  doubtful?: number
  /** cuántos títulos descartados sin abrir se devuelven como muestra (por defecto 12; la auditoría de una fuente nueva pide más) */
  sampleSize?: number
  pauseMs?: number
  fetchImpl?: typeof fetch
}

/** Número del aviso en la dirección (los portales los asignan en orden): sirve para leer lo más reciente primero cuando el sitemap no trae fechas (Infoempleo). */
export const urlNumericId = (u: string): number => Number(u.match(/(\d{5,})\/?$/)?.[1] ?? u.match(/\/(\d{5,})-/)?.[1] ?? 0)

const norm = (u: string) => {
  try {
    return normalizeSourceUrl(u).url
  } catch {
    return u
  }
}

async function getText(url: string, f: typeof fetch, accept: string): Promise<{ status: number; text: string }> {
  const res = await f(url, { headers: { ...SOURCE_HEADERS, Accept: accept }, signal: AbortSignal.timeout(30_000) })
  // HTML de portales sin API: no siempre es UTF-8 (ver `lib/offer/decode.ts`).
  return { status: res.status, text: res.ok ? decodePage(new Uint8Array(await res.arrayBuffer()), res.headers.get("content-type")) : "" }
}

/** De la página de una oferta (su JSON-LD) a una oferta común. null si la página no publica una oferta legible. */
export function jobFromPage(cfg: Pick<PortalConfig, "key" | "country" | "countryFromUrl">, url: string, html: string): ExternalJob | null {
  const jp = jobPostingFromPage(html)
  if (!jp?.title) return null
  // «… en Alemania»: aviso de reclutamiento internacional; el trabajo no es en un país que atendemos aunque el portal liste provincias españolas.
  if (namesForeignCountry(jp.title)) return null
  const ld = jp.ld
  const lines = htmlToLines(jp.description)
  return {
    sourceKey: `portal:${cfg.key}`,
    sourceName: cfg.key,
    externalId: url.split("/").filter(Boolean).pop() ?? url,
    url,
    title: jp.title.trim(),
    company: jp.company,
    locationText: ld.location,
    countries: ld.location ? [ld.location.split(",").at(-1)!.trim()] : (cfg.countryFromUrl?.(url) ?? cfg.country) ? [(cfg.countryFromUrl?.(url) ?? cfg.country)!] : undefined,
    workMode: ld.remote ? WORK.TELECOMMUTE : undefined,
    remote: ld.remote,
    employmentType: detectEmploymentType("", ld),
    postedAt: ld.datePosted,
    validThrough: ld.validThrough,
    salary: ld.salary && ["COP", "CLP", "ARS", "MXN", "PEN", "UYU", "BRL", "USD", "EUR"].includes(ld.salary.currency) ? (ld.salary as ExternalJob["salary"]) : undefined,
    description: lines.join("\n"),
  }
}

export async function fetchPortal(cfg: PortalConfig, opts: PortalOptions = {}): Promise<FetchResult> {
  const f = opts.fetchImpl ?? fetch
  const notes: string[] = []
  const robots: Robots = await loadRobots(cfg.origin, f)
  if (robots.blocked) return { jobs: [], complete: false, notes: [robots.reason ?? `${cfg.name} no permite lectura automática`] }

  // 1) direcciones de las ofertas, desde los sitemaps que el sitio publica
  const urls: { loc: string; lastmod?: string }[] = []
  for (const sm of cfg.sitemaps) {
    if (!isAllowed(robots, new URL(sm).pathname)) {
      notes.push(`El robots.txt no permite leer ${sm}`)
      continue
    }
    const r = await getText(sm, f, "application/xml,text/xml")
    if (BLOCK.has(r.status)) return { jobs: [], complete: false, notes: [...notes, `${cfg.name} respondió ${r.status} al pedir su sitemap: se detuvo`] }
    const parsed = parseSitemap(r.text)
    if (!parsed.index) urls.push(...parsed.entries)
    else
      for (const child of parsed.entries.filter((e) => !cfg.childFilter || cfg.childFilter.test(e.loc))) {
        await sleep(opts.pauseMs ?? 1200)
        const c = await getText(child.loc, f, "application/xml,text/xml")
        if (BLOCK.has(c.status)) return { jobs: [], complete: false, notes: [...notes, `${cfg.name} respondió ${c.status} al pedir un sitemap: se detuvo`] }
        urls.push(...parseSitemap(c.text).entries)
      }
  }

  // 2) cuáles leer: ofertas nuevas, de tecnología si se pidió, las más recientes primero
  const fresh = urls
    .filter((u) => cfg.jobUrl.test(u.loc))
    .filter((u) => !opts.known?.has(norm(u.loc)))
    .filter((u) => isAllowed(robots, new URL(u.loc).pathname + new URL(u.loc).search))
    .map((u) => ({ ...u, role: classifyRole({ title: cfg.titleFromUrl(u.loc) }) }))
  const order = (a: (typeof fresh)[number], b: (typeof fresh)[number]) => (b.lastmod ?? "").localeCompare(a.lastmod ?? "") || urlNumericId(b.loc) - urlNumericId(a.loc)
  const budget = opts.maxPages ?? 100
  let candidates: (typeof fresh)[number][]
  let prefiltered = 0
  let prefilteredSample: string[] | undefined
  if (opts.onlyTech) {
    // Solo tecnología por el título de la dirección, PERO los títulos que no dicen nada («analista», «coordinador»…, `basis: ninguna`) se abren hasta un tope para decidir con la oferta delante;
    // lo que el título ya ubica en otra área (ventas, finanzas…) se descarta sin abrir. Lo descartado se cuenta (embudo).
    const tech = fresh.filter((u) => u.role.tech).sort(order)
    const doubtful = fresh.filter((u) => !u.role.tech && u.role.basis === "ninguna").sort(order).slice(0, Math.min(opts.doubtful ?? 0, Math.max(0, budget - tech.length)))
    candidates = [...tech, ...doubtful].slice(0, budget)
    prefiltered = fresh.length - candidates.length
    const chosen = new Set(candidates.map((c) => c.loc))
    prefilteredSample = fresh.filter((u) => !chosen.has(u.loc)).sort(order).slice(0, opts.sampleSize ?? 12).map((u) => cfg.titleFromUrl(u.loc))
  } else {
    candidates = fresh.map((u) => ({ ...u, tech: opts.techFirst ? u.role.tech : false })).sort((a, b) => Number(b.tech) - Number(a.tech) || order(a, b)).slice(0, budget)
  }
  notes.push(`${urls.length} avisos en el sitemap; ${candidates.length} candidatos nuevos${opts.onlyTech ? ` (tecnología y títulos dudosos; ${prefiltered} descartados por el título)` : ""}`)

  // 3) una página por vez, con pausa; ante un bloqueo, se detiene
  const jobs: ExternalJob[] = []
  // Una página que falla (tiempo agotado, conexión cortada, HTML raro) se anota y se sigue: lanzar aquí perdía TODO lo leído antes, y como el orden es fijo, una dirección que siempre cuelga
  // bloqueaba al portal entero en cada corrida (1-ene-2027). Tras {MAX_FAILS} fallos seguidos se detiene devolviendo lo leído (es la red o el sitio, no una página).
  let failed = 0
  let streak = 0
  let firstError: string | undefined
  for (const c of candidates) {
    await sleep(opts.pauseMs ?? 1200)
    try {
      const r = await getText(c.loc, f, "text/html")
      if (BLOCK.has(r.status)) {
        notes.push(`${cfg.name} respondió ${r.status}: se detuvo (no se reintenta)`)
        break
      }
      const j = r.text ? jobFromPage(cfg, c.loc, r.text) : null
      if (j) jobs.push(j)
      streak = 0
    } catch (e) {
      failed++
      streak++
      firstError ??= `${c.loc}: ${(e as Error).message}`.slice(0, 200)
      if (streak >= PORTAL_MAX_FAILS) {
        notes.push(`${cfg.name}: ${streak} páginas seguidas fallaron: se detuvo (${firstError})`)
        break
      }
    }
  }
  if (failed) notes.push(`${cfg.name}: ${failed} páginas no se pudieron leer (ej.: ${firstError})`)
  // Un sitemap de decenas de miles de avisos no se lee completo en una corrida: no se cierra nada por «no aparecer».
  return { jobs, complete: false, notes, prefiltered: prefiltered || undefined, prefilteredSample }
}
