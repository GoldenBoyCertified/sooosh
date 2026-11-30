import type { FetchResult } from "../types"
import { fetchPortal, type PortalConfig, type PortalOptions } from "./portal"

/**
 * Sitios de empleo de empresas colombianas que publican sus ofertas con datos estructurados (JSON-LD o microdatos) y un sitemap abierto. Se leen con el mismo lector
 * de portales (robots.txt, sitemap, página de cada oferta) y se guardan bajo una sola fuente, `portal:empresas`; la empresa sale del `hiringOrganization` de cada oferta.
 * Hallados el 30-nov-2026 sondeando 210 dominios de empresas colombianas (docs/FUENTES-DE-EMPLEO.md §17). Para sumar otro: su sitemap, la forma de la dirección de una oferta y su país.
 */
const site = (name: string, origin: string, jobUrl: RegExp, titleFromUrl: PortalConfig["titleFromUrl"]): PortalConfig => ({
  key: "empresas",
  name,
  origin,
  country: "CO",
  scope: "all",
  sitemaps: [`${origin}/sitemap.xml`],
  jobUrl,
  titleFromUrl,
})

/** SuccessFactors con sitio propio: `/job/<ciudad>-<cargo>/<id>/`. */
const successFactors = (name: string, origin: string) =>
  site(name, origin, /\/job\/[^/]+\/\d+\/?$/, (u) => decodeURIComponent(u.split("/job/")[1]?.split("/")[0] ?? "").replace(/[-_]+/g, " "))

/** Teamtailor: `/jobs/<id>-<cargo>`. */
const teamtailor = (name: string, origin: string) =>
  site(name, origin, /\/jobs\/\d+-[^/]+$/, (u) => decodeURIComponent(u.split("/jobs/")[1] ?? "").replace(/^\d+-/, "").replace(/-/g, " "))

export const EMPRESAS: PortalConfig[] = [
  successFactors("Terpel", "https://trabajos.terpel.com"),
  successFactors("Ecopetrol", "https://jobs.ecopetrol.com.co"),
  successFactors("ISA", "https://jobs.isa.co"),
  successFactors("Colsubsidio", "https://trabajaconnosotros.colsubsidio.com"),
  teamtailor("Choucair", "https://talento.choucairtesting.com"),
  teamtailor("Sofka", "https://oportunidades.sofka.com.co"),
]

/** Lee cada sitio, uno tras otro; un sitio que falla no detiene a los demás. El tope de páginas se reparte entre todos. */
export async function fetchEmpresas(opts: PortalOptions & { sites?: PortalConfig[] } = {}): Promise<FetchResult> {
  const sites = opts.sites ?? EMPRESAS
  const per = Math.max(1, Math.ceil((opts.maxPages ?? 100) / sites.length))
  const notes: string[] = []
  const out: FetchResult = { jobs: [], complete: false, notes }
  for (const s of sites) {
    try {
      const r = await fetchPortal(s, { ...opts, maxPages: per })
      out.jobs.push(...r.jobs)
      notes.push(...(r.notes ?? []).map((n) => `${s.name}: ${n}`))
    } catch (e) {
      notes.push(`${s.name}: ${(e as Error).message}`)
    }
  }
  return out
}
