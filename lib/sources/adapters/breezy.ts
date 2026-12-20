import { SOURCE_HEADERS, type ExternalJob, type FetchResult, withRetry } from "../types"

/** Breezy HR: `{empresa}.breezy.hr/json` (lista pública, sin clave; no trae la descripción: el detalle está en el enlace original). */
type BzPlace = { name?: string; city?: string; country?: { id?: string; name?: string }; is_remote?: boolean }
type BzJob = { id: string; name?: string; url?: string; published_date?: string; type?: { name?: string }; location?: BzPlace; locations?: BzPlace[]; department?: string; company?: { name?: string } }

export function mapBreezyJob(j: BzJob, account: string, company?: string): ExternalJob | null {
  if (!j.name || !j.url) return null
  const places = j.locations?.length ? j.locations : j.location ? [j.location] : []
  const countries = [...new Set(places.map((p) => p.country?.id).filter((x): x is string => !!x))]
  const remote = places.some((p) => p.is_remote)
  const locationText = [...new Set(places.map((p) => [p.city, p.country?.name].filter(Boolean).join(", ")).filter(Boolean))].join("; ")
  return {
    sourceKey: `breezy:${account}`,
    sourceName: "breezy",
    externalId: j.id,
    url: j.url,
    applyUrl: j.url,
    title: j.name,
    company: company ?? j.company?.name ?? account,
    locationText: locationText || undefined,
    countries: countries.length ? countries : undefined,
    workMode: remote ? "remoto" : undefined,
    remote,
    department: j.department || undefined,
    employmentType: /full/i.test(j.type?.name ?? "") ? "Tiempo completo" : undefined,
    postedAt: j.published_date,
    description: [j.name, j.department, locationText].filter(Boolean).join("\n"),
  }
}

export async function fetchBreezy(account: string, company?: string, opts: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {}): Promise<FetchResult> {
  const res = await withRetry(opts.fetchImpl ?? fetch)(`https://${account}.breezy.hr/json`, { headers: SOURCE_HEADERS, signal: opts.signal ?? AbortSignal.timeout(30_000) })
  if (res.status === 404) throw new Error(`No existe el tablero «${account}» en Breezy`)
  if (!res.ok) throw new Error(`Breezy respondió ${res.status}`)
  const d = (await res.json()) as BzJob[]
  return { jobs: (Array.isArray(d) ? d : []).map((j) => mapBreezyJob(j, account, company)).filter((x): x is ExternalJob => !!x), complete: true }
}
