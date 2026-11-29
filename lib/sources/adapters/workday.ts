import { detectGeo, SERVED_CODES } from "@/lib/jobs/geo"
import { htmlToLines } from "../text"
import { SOURCE_HEADERS, sleep, type ExternalJob, type FetchResult, withRetry } from "../types"

/**
 * Workday (el sistema de selección de las grandes empresas): cada tablero público tiene una API JSON sin clave,
 * `POST https://{empresa}.wd{N}.myworkdayjobs.com/wday/cxs/{empresa}/{sitio}/jobs` (lista, 20 por página) y
 * `GET …/wday/cxs/{empresa}/{sitio}{ruta}` (detalle con la descripción). Su robots.txt solo veda `/refreshFacet/`. Hallado el 29-nov-2026 (docs/FUENTES-DE-EMPLEO.md §16).
 *
 * El «token» del directorio es `empresa.wdN.Sitio` (p. ej. `rappi.wd12.Rappi_jobs`): se parte por los dos primeros puntos. Los tableros de empresas globales traen miles de
 * vacantes de todo el mundo, así que la lista se filtra por el lugar (código de país o ciudad) ANTES de pedir cada detalle, y se piden como máximo `maxDetails` por lectura.
 */
type WdItem = { title?: string; externalPath?: string; locationsText?: string; postedOn?: string; bulletFields?: string[]; timeType?: string }
type WdInfo = {
  title?: string
  jobDescription?: string
  location?: string
  additionalLocations?: string[] | null
  startDate?: string
  timeType?: string
  remoteType?: string | null
  jobReqId?: string
  externalUrl?: string
  country?: { descriptor?: string } | null
  endDate?: string | null
}

/** Códigos de país de 3 letras que usa Workday en el lugar («COL-Bogotá», «ESP-Madrid») → nombre de país que entiende `externalToDraft`. */
const ISO3: Record<string, string> = { COL: "CO", MEX: "MX", ESP: "ES", PER: "PE", CHL: "CL", ARG: "AR", URY: "UY", ECU: "EC", PAN: "PA", CRI: "CR", GTM: "GT", DOM: "DO", SLV: "SV", HND: "HN", NIC: "NI", PRY: "PY", BOL: "BO", VEN: "VE", PRI: "PR", BRA: "BR" }

/** ¿El lugar que muestra la lista es de un país que atendemos (o no se puede saber)? */
export function wdLocationServed(text: string | undefined): boolean {
  if (!text) return true
  if (/^\d+ locations?$/i.test(text.trim())) return true // varios lugares: se decide con el detalle
  const m = text.trim().match(/^([A-Z]{3})\b/)
  if (m && ISO3[m[1]]) return SERVED_CODES.has(ISO3[m[1]])
  if (m && /^[A-Z]{3}$/.test(m[1])) return false // otro país con código de 3 letras
  return detectGeo(text).countries.some((c) => SERVED_CODES.has(c))
}

export function parseWdToken(token: string): { tenant: string; wd: string; site: string } | null {
  const m = token.match(/^([a-z0-9-]+)\.(wd\d+)\.([A-Za-z0-9_-]+)$/i)
  return m ? { tenant: m[1], wd: m[2].toLowerCase(), site: m[3] } : null
}

const EMPLOYMENT: [RegExp, string][] = [
  [/full[- ]?time|tiempo completo/i, "Tiempo completo"],
  [/part[- ]?time|medio tiempo/i, "Medio tiempo"],
  [/intern|pasant|pr[aá]ctic|apprentice/i, "Prácticas"],
  [/contract|temporal|fixed/i, "Contrato"],
]

export function mapWorkdayJob(info: WdInfo, item: WdItem, company?: string): ExternalJob | null {
  const url = info.externalUrl
  const title = (info.title ?? item.title ?? "").trim()
  if (!url || !title) return null
  const country = info.country?.descriptor || undefined
  const remote = /remote|remoto/i.test(info.remoteType ?? "")
  return {
    sourceKey: "", // lo completa el llamador (lleva el token del tablero)
    sourceName: "workday",
    externalId: info.jobReqId || item.bulletFields?.[0] || url.split("/").pop() || url,
    url,
    applyUrl: url,
    title,
    company,
    locationText: [info.location, ...(info.additionalLocations ?? [])].filter(Boolean).join(" · ") || item.locationsText,
    countries: country ? [country] : undefined,
    workMode: remote ? "remoto" : undefined,
    remote: remote ? true : undefined,
    employmentType: EMPLOYMENT.find(([re]) => re.test(info.timeType ?? item.timeType ?? ""))?.[1],
    postedAt: info.startDate || undefined,
    validThrough: info.endDate || undefined,
    description: htmlToLines(info.jobDescription).join("\n"),
  }
}

export async function fetchWorkday(token: string, company?: string, opts: { fetchImpl?: typeof fetch; signal?: AbortSignal; pauseMs?: number; maxList?: number; maxDetails?: number } = {}): Promise<FetchResult> {
  const t = parseWdToken(token)
  if (!t) throw new Error(`Tablero de Workday mal escrito («${token}»): se espera empresa.wdN.Sitio`)
  const f = withRetry(opts.fetchImpl ?? fetch)
  const pause = opts.pauseMs ?? (process.env.VITEST ? 0 : 300)
  const base = `https://${t.tenant}.${t.wd}.myworkdayjobs.com/wday/cxs/${t.tenant}/${t.site}`
  const headers = { ...SOURCE_HEADERS, "Content-Type": "application/json" }
  const items: WdItem[] = []
  const cap = opts.maxList ?? 1000
  let total = 0
  for (let offset = 0; offset < cap; offset += 20) {
    if (offset) await sleep(pause)
    const res = await f(`${base}/jobs`, { method: "POST", headers, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: "" }), signal: opts.signal ?? AbortSignal.timeout(30_000) })
    if (res.status === 404 || res.status === 422) throw new Error(`No existe el tablero «${token}» en Workday`)
    if (!res.ok) throw new Error(`Workday respondió ${res.status}`)
    const d = (await res.json()) as { total?: number; jobPostings?: WdItem[] }
    total = d.total ?? total
    items.push(...(d.jobPostings ?? []))
    if (!d.jobPostings?.length || offset + 20 >= total) break
  }
  const candidates = items.filter((i) => i.externalPath && wdLocationServed(i.locationsText)).slice(0, opts.maxDetails ?? 80)
  const jobs: ExternalJob[] = []
  for (const item of candidates) {
    await sleep(pause)
    try {
      const d = await f(`${base}${item.externalPath}`, { headers: SOURCE_HEADERS, signal: opts.signal ?? AbortSignal.timeout(30_000) })
      if (!d.ok) continue
      const j = mapWorkdayJob(((await d.json()) as { jobPostingInfo?: WdInfo }).jobPostingInfo ?? {}, item, company)
      if (j) jobs.push({ ...j, sourceKey: `workday:${token}` })
    } catch {
      /* una vacante sin detalle no tumba el tablero */
    }
  }
  // Se lee solo lo de países atendidos y con tope: no es una lectura «completa», así que nada se cierra por no aparecer (lo cierra la caducidad de fuentes sin verse).
  return { jobs, complete: false }
}
