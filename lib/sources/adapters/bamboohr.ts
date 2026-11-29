import type { WorkMode } from "@/lib/jobs/draft"
import { htmlToLines } from "../text"
import { SOURCE_HEADERS, sleep, type ExternalJob, type FetchResult, withRetry } from "../types"

/**
 * BambooHR: `{empresa}.bamboohr.com/careers/list` (público, sin clave) lista las vacantes; la descripción, la fecha y el lugar completo salen del detalle de cada una
 * (`/careers/{id}/detail`). Lo usan fintech y startups de México y Colombia (Konfío, Albo, Bold…). Hallado el 29-nov-2026 (docs/FUENTES-DE-EMPLEO.md §15).
 */
type BhItem = {
  id: string | number
  jobOpeningName?: string
  departmentLabel?: string | null
  employmentStatusLabel?: string | null
  location?: { city?: string | null; state?: string | null } | null
  atsLocation?: { country?: string | null; state?: string | null; province?: string | null; city?: string | null } | null
  isRemote?: boolean | null
}
type BhDetail = {
  description?: string
  datePosted?: string
  jobOpeningShareUrl?: string
  location?: { city?: string | null; state?: string | null; addressCountry?: string | null } | null
  employmentStatusLabel?: string | null
}

const EMPLOYMENT: [RegExp, string][] = [
  [/full[- ]?time/i, "Tiempo completo"],
  [/part[- ]?time/i, "Medio tiempo"],
  [/intern|pasant|pr[aá]ctic/i, "Prácticas"],
  [/contract|freelance|temporary|temporal/i, "Contrato"],
]

/** Marcadores que no son vacantes (hallados el 29-nov-2026: «Test», «Prueba», «Demo Job for Hiring Call», «Spontaneous Job Application», «¿No encontraste tu vacante ideal?»). */
const NOT_A_JOB = /^(test|prueba|demo\b|spontaneous|aplicaci[oó]n espont[aá]nea|candidatura espont[aá]nea|¿no encontraste|banco de talentos?|talent pool)/i

export function mapBambooOffer(item: BhItem, detail: BhDetail | null, slug: string, company?: string): ExternalJob | null {
  if (!item.jobOpeningName || NOT_A_JOB.test(item.jobOpeningName.trim())) return null
  const id = String(item.id)
  const url = detail?.jobOpeningShareUrl || `https://${slug}.bamboohr.com/careers/${id}`
  const country = item.atsLocation?.country || detail?.location?.addressCountry || undefined
  const place = [item.atsLocation?.city || item.location?.city || detail?.location?.city, item.atsLocation?.state || item.location?.state || detail?.location?.state].filter(Boolean)
  const mode: WorkMode | undefined = item.isRemote ? "remoto" : undefined
  const status = item.employmentStatusLabel ?? detail?.employmentStatusLabel ?? ""
  return {
    sourceKey: `bamboohr:${slug}`,
    sourceName: "bamboohr",
    externalId: id,
    url,
    applyUrl: url,
    title: item.jobOpeningName.trim(),
    company,
    locationText: [...place, country].filter(Boolean).join(", ") || undefined,
    countries: country ? [country] : undefined,
    workMode: mode,
    remote: mode ? true : undefined,
    department: item.departmentLabel || undefined,
    employmentType: EMPLOYMENT.find(([re]) => re.test(status))?.[1],
    postedAt: detail?.datePosted || undefined,
    description: htmlToLines(detail?.description).join("\n"),
  }
}

export async function fetchBambooHR(slug: string, company?: string, opts: { fetchImpl?: typeof fetch; signal?: AbortSignal; pauseMs?: number; maxDetails?: number } = {}): Promise<FetchResult> {
  const f = withRetry(opts.fetchImpl ?? fetch)
  const base = `https://${encodeURIComponent(slug)}.bamboohr.com/careers`
  const res = await f(`${base}/list`, { headers: SOURCE_HEADERS, signal: opts.signal ?? AbortSignal.timeout(30_000) })
  if (res.status === 404) throw new Error(`No existe la empresa «${slug}» en BambooHR`)
  if (!res.ok) throw new Error(`BambooHR respondió ${res.status}`)
  const list = ((await res.json()) as { result?: BhItem[] }).result ?? []
  const cap = opts.maxDetails ?? 80
  const jobs: ExternalJob[] = []
  for (const item of list.slice(0, cap)) {
    await sleep(opts.pauseMs ?? (process.env.VITEST ? 0 : 300))
    let detail: BhDetail | null = null
    try {
      const d = await f(`${base}/${encodeURIComponent(String(item.id))}/detail`, { headers: SOURCE_HEADERS, signal: opts.signal ?? AbortSignal.timeout(30_000) })
      if (d.ok) detail = ((await d.json()) as { result?: { jobOpening?: BhDetail } }).result?.jobOpening ?? null
    } catch {
      /* sin detalle: la oferta se guarda con lo de la lista */
    }
    const j = mapBambooOffer(item, detail, slug, company)
    if (j) jobs.push(j)
  }
  // Solo es «completa» si se leyó el detalle de todas: si no, lo que no se vio no debe cerrarse por «dejar de aparecer».
  return { jobs, complete: list.length <= cap }
}
