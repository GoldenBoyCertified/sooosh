import type { WorkMode } from "@/lib/jobs/draft"
import { detectGeo } from "@/lib/jobs/geo"
import { SOURCE_HEADERS, type ExternalJob, type FetchResult, withRetry } from "../types"

/** Gem: `api.gem.com/job_board/v0/{tablero}/job_posts/` (API pública de tableros, sin clave, parecida a la de Greenhouse). Trae la descripción en texto plano. */
type GemPost = {
  id: string
  title?: string
  absolute_url?: string
  content_plain?: string
  first_published_at?: string
  created_at?: string
  employment_type?: string
  location_type?: string
  location?: { name?: string } | null
  offices?: { name?: string; location?: { name?: string } | string }[]
  departments?: { name?: string }[]
}

const MODE: Record<string, WorkMode> = { remote: "remoto", hybrid: "hibrido", in_office: "presencial", onsite: "presencial" }
const TYPE: Record<string, string> = { full_time: "Tiempo completo", part_time: "Medio tiempo", intern: "Prácticas", internship: "Prácticas", contract: "Contrato", contractor: "Contrato", temporary: "Contrato" }

export function mapGemJob(j: GemPost, board: string, company?: string): ExternalJob | null {
  if (!j.id || !j.title || !j.absolute_url) return null
  const places = [j.location?.name, ...(j.offices ?? []).map((o) => (typeof o.location === "string" ? o.location : (o.location?.name ?? o.name)))].filter((x): x is string => !!x)
  const locationText = [...new Set(places)].join("; ") || undefined
  const mode = j.location_type ? MODE[j.location_type.toLowerCase()] : undefined
  const countries = locationText ? detectGeo(locationText).countries : []
  return {
    sourceKey: `gem:${board}`,
    sourceName: "gem",
    externalId: j.id,
    url: j.absolute_url,
    applyUrl: j.absolute_url,
    title: j.title.trim(),
    company: company ?? board,
    locationText,
    countries: countries.length ? countries : undefined,
    workMode: mode,
    remote: mode === "remoto",
    employmentType: j.employment_type ? TYPE[j.employment_type.toLowerCase()] : undefined,
    department: j.departments?.[0]?.name || undefined,
    postedAt: j.first_published_at ?? j.created_at,
    description: (j.content_plain ?? "").trim() || [j.title, locationText].filter(Boolean).join("\n"),
  }
}

export async function fetchGem(board: string, company?: string, opts: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {}): Promise<FetchResult> {
  const res = await withRetry(opts.fetchImpl ?? fetch)(`https://api.gem.com/job_board/v0/${encodeURIComponent(board)}/job_posts/`, { headers: SOURCE_HEADERS, signal: opts.signal ?? AbortSignal.timeout(30_000) })
  if (res.status === 404) throw new Error(`No existe el tablero «${board}» en Gem`)
  if (!res.ok) throw new Error(`Gem respondió ${res.status}`)
  const d = (await res.json()) as GemPost[]
  return { jobs: (Array.isArray(d) ? d : []).map((j) => mapGemJob(j, board, company)).filter((x): x is ExternalJob => !!x), complete: true }
}
