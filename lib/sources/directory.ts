import { eq, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { companyCandidates, jobs } from "@/lib/db/schema"
import { COUNTRIES } from "@/lib/jobs/geo"
import type { DirectoryEntry } from "./directory-shared"
import { ATS_NAME, listCompanies, type Ats } from "./companies"
import { friendlyError } from "./status"

/**
 * Trazabilidad por empresa (página «Fuentes»): de qué tablero sale cada oferta, cómo se halló la empresa, cuándo se leyó y qué aporta hoy.
 * Los países son los de sus ofertas activas (no la sede de la empresa: ese dato no lo tenemos). Los errores técnicos nunca salen.
 */
export type CompanyCard = {
  id: string
  name: string
  platform: string
  /** tablero público de la empresa; null si su dirección no se puede armar */
  url: string | null
  offers: number
  new48: number
  salary: number
  countries: { name: string; n: number }[]
  /** cómo llegó al directorio */
  origin: string
  addedAt: string
  lastReadAt: string | null
  /** problema de la última lectura, en palabras; null si salió bien */
  problem: string | null
  active: boolean
}

/** Dirección del tablero público. Los tableros de Workday y las cuentas numéricas de Workable no tienen una dirección que se pueda armar. */
export function boardUrl(ats: Ats, token: string): string | null {
  const t = encodeURIComponent(token)
  switch (ats) {
    case "greenhouse": return `https://boards.greenhouse.io/${t}`
    case "lever": return `https://jobs.lever.co/${t}`
    case "ashby": return `https://jobs.ashbyhq.com/${t}`
    case "workable": return /^\d+$/.test(token) ? null : `https://apply.workable.com/${t}`
    case "recruitee": return `https://${t}.recruitee.com`
    case "smartrecruiters": return `https://careers.smartrecruiters.com/${t}`
    case "personio": return `https://${t}.jobs.personio.de`
    case "bamboohr": return `https://${t}.bamboohr.com/careers`
    case "teamtailor": return `https://${t}.teamtailor.com`
    case "breezy": return `https://${t}.breezy.hr`
    case "gem": return `https://jobs.gem.com/${t}`
    case "workday": return null
  }
}

export async function companyDirectory(db: Db): Promise<CompanyCard[]> {
  const [companies, rows] = await Promise.all([
    listCompanies(db),
    db
      .select({
        key: jobs.sourceKey,
        country: jobs.country,
        company: sql<string>`max(${jobs.company})`,
        n: sql<number>`count(*)::int`,
        new48: sql<number>`count(*) filter (where ${jobs.createdAt} > now() - interval '48 hours')::int`,
        salary: sql<number>`count(*) filter (where ${jobs.salary} is not null)::int`,
      })
      .from(jobs)
      .where(eq(jobs.status, "activa"))
      .groupBy(jobs.sourceKey, jobs.country),
  ])
  const byKey = new Map<string, typeof rows>()
  for (const r of rows) if (r.key) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r])
  const iso = (v: string | Date | null) => (v ? new Date(v).toISOString() : null)
  return companies
    .map((c) => {
      const mine = byKey.get(`${c.ats}:${c.token}`) ?? []
      const sum = (k: "n" | "new48" | "salary") => mine.reduce((a, r) => a + r[k], 0)
      const status = c.lastStatus ?? ""
      return {
        id: c.id,
        name: c.name ?? mine[0]?.company ?? c.token,
        platform: ATS_NAME[c.ats as Ats] ?? c.ats,
        url: boardUrl(c.ats as Ats, c.token),
        offers: sum("n"),
        new48: sum("new48"),
        salary: sum("salary"),
        countries: mine
          .map((r) => ({ name: COUNTRIES.find((x) => x.code === r.country)?.name ?? "Sin país", n: r.n }))
          .sort((a, b) => b.n - a.n),
        origin: c.note ?? "sumada a mano",
        addedAt: iso(c.createdAt)!,
        lastReadAt: iso(c.lastSyncedAt),
        problem: /^(Error|Limitada)/.test(status) ? friendlyError(status) : null,
        active: c.active,
      }
    })
    .sort((a, b) => b.offers - a.offers || a.name.localeCompare(b.name, "es"))
}

/**
 * Directorio de empresas: las que conocemos pero cuyo tablero NO leemos (banco, retail, startup…). Sirven de atajo: un botón lleva a su página de empleo
 * (si la hallamos) o a las ofertas de LinkedIn de esa empresa. Las que ya leemos salen como fichas de «Empresas»; las descartadas no salen.
 */
const safeHttp = (u: string | null): string | null => {
  if (!u) return null
  try {
    const x = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`)
    return /^https?:$/.test(x.protocol) && x.hostname.includes(".") ? x.href : null
  } catch {
    return null
  }
}

/** Tope de lo que viaja al navegador (cada fila pesa ~120 B): primero las que tienen página de empleo. */
export const DIRECTORY_MAX = 800

export async function candidateDirectory(db: Db): Promise<DirectoryEntry[]> {
  const rows = await db.select({ id: companyCandidates.id, name: companyCandidates.name, country: companyCandidates.country, careersUrl: companyCandidates.careersUrl, domain: companyCandidates.domain, status: companyCandidates.status }).from(companyCandidates)
  return rows
    .filter((r) => r.status !== "descartada" && r.status !== "activa")
    .map((r) => ({ id: r.id, name: r.name, country: r.country, careersUrl: safeHttp(r.careersUrl) ?? safeHttp(r.domain) }))
    .sort((a, b) => Number(!!b.careersUrl) - Number(!!a.careersUrl) || a.name.localeCompare(b.name, "es"))
    .slice(0, DIRECTORY_MAX)
}
