import { sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { addCompany, listCompanies, parseAtsUrl, type Ats } from "./companies"

/** Tope del directorio: cada empresa es una lectura más, y con el tiempo máximo por corrida una vuelta completa tarda cerca de dos días (las ofertas se dan por cerradas a los diez sin verse). */
export const MAX_COMPANIES = 600
/** Partes de una dirección que no son el nombre de ninguna empresa. */
const NOT_A_COMPANY = new Set(["embed", "api", "jobs", "j", "o", "v0", "v1"])
/** Direcciones de sistemas de selección con API pública, para pedirle a la base solo esas filas y no todas (el tráfico gratis es limitado). */
const ATS_HOSTS = "(greenhouse\\.io|jobs\\.lever\\.co|jobs\\.ashbyhq\\.com|apply\\.workable\\.com|jobs\\.smartrecruiters\\.com|\\.recruitee\\.com|\\.jobs\\.personio\\.|\\.bamboohr\\.com|\\.teamtailor\\.com|\\.breezy\\.hr|jobs\\.gem\\.com)"

export function companyFromLink(url: string): { ats: Ats; token: string } | null {
  const hit = parseAtsUrl(url)
  return hit && !NOT_A_COMPANY.has(hit.token.toLowerCase()) ? hit : null
}

/** Suma al directorio las empresas de estos enlaces que aún no estén (sin repetir y sin pasar del tope). Devuelve las nuevas. */
export async function learnFromLinks(db: Db, urls: string[]): Promise<string[]> {
  const found = new Map<string, { ats: Ats; token: string }>()
  for (const u of urls) {
    const c = companyFromLink(u)
    if (c) found.set(`${c.ats}:${c.token.toLowerCase()}`, c)
  }
  if (!found.size) return []
  const known = await listCompanies(db)
  const have = new Set(known.map((c) => `${c.ats}:${c.token.toLowerCase()}`))
  const added: string[] = []
  for (const [key, c] of found) {
    if (have.has(key) || known.length + added.length >= MAX_COMPANIES) continue
    if ((await addCompany(db, { ...c, note: "aprendida de un enlace de postulación" })).created) added.push(key)
  }
  return added
}

/** Aprende de los botones «Postular» de las ofertas activas y de lo que la gente guardó en «Mis ofertas» (solo el nombre del tablero: ningún dato de la persona). */
export async function learnCompanies(db: Db): Promise<string[]> {
  const res: unknown = await db.execute(sql`
    select u.url from (
      select unnest(array[source_url, apply->>'url']) as url from public.jobs where status = 'activa'
      union select unnest(array[source_url, original_url]) from public.tracked_offers
    ) u where u.url ~* ${ATS_HOSTS}`)
  const rows = (Array.isArray(res) ? res : ((res as { rows?: unknown[] }).rows ?? [])) as { url: string }[]
  return learnFromLinks(db, rows.map((r) => r.url))
}
