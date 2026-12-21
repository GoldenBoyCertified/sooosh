import { and, desc, eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { sourceCompanies } from "@/lib/db/schema"

export type Ats = "greenhouse" | "lever" | "ashby" | "workable" | "recruitee" | "smartrecruiters" | "personio" | "bamboohr" | "workday" | "teamtailor" | "breezy" | "gem"
/** Sistemas de selección con API pública de tableros. */
export const ATS_LIST: Ats[] = ["greenhouse", "lever", "ashby", "workable", "recruitee", "smartrecruiters", "personio", "bamboohr", "workday", "teamtailor", "breezy", "gem"]
export const ATS_NAME: Record<Ats, string> = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", workable: "Workable", recruitee: "Recruitee", smartrecruiters: "SmartRecruiters", personio: "Personio", bamboohr: "BambooHR", workday: "Workday", teamtailor: "Teamtailor", breezy: "Breezy", gem: "Gem" }

export const TOKEN_RE = /^[a-z0-9][a-z0-9_.-]{1,59}$/i

/** Del enlace de una oferta o de un tablero → de qué sistema de selección es y cuál es el nombre del tablero de la empresa. */
export function parseAtsUrl(raw: string): { ats: Ats; token: string } | null {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return null
  }
  const host = u.hostname.toLowerCase()
  const seg = u.pathname.split("/").filter(Boolean)
  let hit: { ats: Ats; token: string } | null = null
  if (/(^|\.)greenhouse\.io$/.test(host)) {
    const t = host.startsWith("boards-api.") ? seg[2] : seg[0] // /v1/boards/{token}/jobs | /{token}/jobs/{id}
    if (t) hit = { ats: "greenhouse", token: t }
  } else if (host === "jobs.lever.co" || host === "api.lever.co") {
    const t = host === "api.lever.co" ? seg[2] : seg[0] // /v0/postings/{site} | /{site}/{id}
    if (t) hit = { ats: "lever", token: t }
  } else if (host === "jobs.ashbyhq.com" || host === "api.ashbyhq.com") {
    const t = host === "api.ashbyhq.com" ? seg[2] : seg[0] // /posting-api/job-board/{name} | /{name}/{id}
    if (t) hit = { ats: "ashby", token: t }
  }
  else if (host === "apply.workable.com" || host.endsWith(".workable.com")) {
    const t = host === "apply.workable.com" ? (seg[0] === "api" ? seg[4] : seg[0]) : host.split(".")[0] // apply.workable.com/{cuenta}/j/… | {cuenta}.workable.com
    if (t && t !== "www" && t !== "apply") hit = { ats: "workable", token: t }
  } else if (host.endsWith(".recruitee.com") && host !== "www.recruitee.com") hit = { ats: "recruitee", token: host.split(".")[0] }
  else if (host === "jobs.smartrecruiters.com" || host === "careers.smartrecruiters.com" || host === "api.smartrecruiters.com") {
    const t = host === "api.smartrecruiters.com" ? seg[2] : seg[0] // /v1/companies/{empresa}/… | /{empresa}/{id}
    if (t) hit = { ats: "smartrecruiters", token: t }
  } else if (/\.jobs\.personio\.(de|com)$/.test(host)) hit = { ats: "personio", token: host.split(".")[0] }
  else if (/\.bamboohr\.com$/.test(host) && host.split(".").length === 3 && host.split(".")[0] !== "www") hit = { ats: "bamboohr", token: host.split(".")[0] }
  else if (/^(?!www\.|app\.|career\.|api\.)[^.]+\.teamtailor\.com$/.test(host)) hit = { ats: "teamtailor", token: host.split(".")[0] }
  else if (/^(?!www\.|app\.|api\.)[^.]+\.breezy\.hr$/.test(host)) hit = { ats: "breezy", token: host.split(".")[0] }
  else if (host === "jobs.gem.com" || host === "api.gem.com") {
    const t = host === "api.gem.com" ? seg[2] : seg[0] // /job_board/v0/{tablero}/job_posts | /{tablero}/{id}
    if (t) hit = { ats: "gem", token: t }
  }
  return hit && TOKEN_RE.test(hit.token) ? hit : null
}

export async function listCompanies(db: Db) {
  return db.select().from(sourceCompanies).orderBy(desc(sourceCompanies.createdAt))
}

/** Umbral de una falla «de sistema»: si tantas empresas (o esta fracción) fallan a la vez, no es una empresa suelta sino el proveedor, la red o nosotros. */
export const COMPANY_FAILURE_ALERT = { count: 5, share: 0.2 } as const

/**
 * Empresas activas cuya última lectura terminó en error (el estado `Error: …` que deja `recordCompanySync`). Una sola no tumba la sincronización (es normal
 * que una empresa cierre su tablero), pero 12 a la vez pasaron 9 días sin que nadie lo notara (Ashby y Workable, 20–28-nov-2026): ver docs/INCIDENTES.md.
 */
export async function failingCompanies(db: Db): Promise<{ failing: { ats: string; token: string; status: string }[]; /** empresas cuya fuente pidió esperar (429): se reintentan en la próxima lectura y NO cuentan para la alerta */ limited: { ats: string; token: string }[]; total: number; alert: boolean }> {
  const rows = await db.select({ ats: sourceCompanies.ats, token: sourceCompanies.token, status: sourceCompanies.lastStatus, active: sourceCompanies.active }).from(sourceCompanies)
  const active = rows.filter((r) => r.active)
  const failing = active.filter((r) => (r.status ?? "").startsWith("Error")).map((r) => ({ ats: r.ats, token: r.token, status: r.status ?? "" }))
  const limited = active.filter((r) => (r.status ?? "").startsWith("Limitada")).map((r) => ({ ats: r.ats, token: r.token }))
  return { failing, limited, total: active.length, alert: companyAlert(failing.length, active.length) }
}

/** ¿Son demasiadas empresas con error a la vez? (≥ 5, o ≥ 20 % de las activas) */
export const companyAlert = (failing: number, total: number) => failing >= COMPANY_FAILURE_ALERT.count || (total > 0 && failing / total >= COMPANY_FAILURE_ALERT.share)

/** Agrega una empresa al directorio (si ya estaba, no hace nada). `created` indica si era nueva. */
export async function addCompany(db: Db, c: { ats: Ats; token: string; name?: string; note?: string }): Promise<{ id: string; created: boolean }> {
  const existing = (await db.select({ id: sourceCompanies.id }).from(sourceCompanies).where(and(eq(sourceCompanies.ats, c.ats), eq(sourceCompanies.token, c.token))).limit(1))[0]
  if (existing) return { id: existing.id, created: false }
  const [r] = await db.insert(sourceCompanies).values({ ats: c.ats, token: c.token, name: c.name ?? null, note: c.note ?? null }).returning({ id: sourceCompanies.id })
  return { id: r.id, created: true }
}

export async function removeCompany(db: Db, id: string): Promise<boolean> {
  return (await db.delete(sourceCompanies).where(eq(sourceCompanies.id, id)).returning({ id: sourceCompanies.id })).length > 0
}

export async function setCompanyActive(db: Db, id: string, active: boolean): Promise<boolean> {
  return (await db.update(sourceCompanies).set({ active }).where(eq(sourceCompanies.id, id)).returning({ id: sourceCompanies.id })).length > 0
}

export async function recordCompanySync(db: Db, id: string, status: string, count: number) {
  await db.update(sourceCompanies).set({ lastSyncedAt: new Date().toISOString(), lastStatus: status.slice(0, 200), lastCount: count }).where(eq(sourceCompanies.id, id))
}
