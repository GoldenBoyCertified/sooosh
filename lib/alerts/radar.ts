import { and, desc, eq, gt, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { companyCandidates, followedCandidates, followedCompanies, jobs, sourceCompanies } from "@/lib/db/schema"
import { notifyUser } from "@/lib/push"
import { createNotification } from "./notifications"

export type RadarSummary = { follows: number; notifications: number; opened?: number }

/** Máximo de títulos que se nombran en un aviso. */
const NAMED = 3

/**
 * Radar de empresas: para cada empresa que alguien sigue, avisa de las ofertas ACTIVAS que entraron a Sooosh después de la última revisión (`radar_at`).
 * Una sola notificación por empresa y pasada (el `ref` incluye la oferta más nueva, así nunca se repite). Va después de leer las fuentes.
 */
export async function runRadar(db: Db, now: Date = new Date(), log: (l: string) => void = () => {}): Promise<RadarSummary> {
  const s: RadarSummary = { follows: 0, notifications: 0 }
  const follows = await db
    .select({ userId: followedCompanies.userId, companyId: followedCompanies.companyId, radarAt: followedCompanies.radarAt, name: sourceCompanies.name, ats: sourceCompanies.ats, token: sourceCompanies.token })
    .from(followedCompanies)
    .innerJoin(sourceCompanies, eq(sourceCompanies.id, followedCompanies.companyId))
  for (const f of follows) {
    s.follows++
    const key = `${f.ats}:${f.token}`
    const fresh = await db
      .select({ id: jobs.id, title: jobs.title })
      .from(jobs)
      .where(and(eq(jobs.sourceKey, key), eq(jobs.status, "activa"), gt(jobs.createdAt, f.radarAt)))
      .orderBy(desc(jobs.createdAt))
      .limit(50)
    if (fresh.length) {
      const name = f.name ?? f.token
      const n = fresh.length
      const created = await createNotification(db, {
        userId: f.userId,
        kind: "empresa_nueva",
        ref: `${f.companyId}:${fresh[0].id}`,
        title: `${name} publicó ${n >= 50 ? "50+" : n} ${n === 1 ? "oferta nueva" : "ofertas nuevas"}`,
        body: fresh.slice(0, NAMED).map((j) => j.title).join(" · "),
        href: "/ofertas?tab=guardados",
      })
      if (created) {
        s.notifications++
        log(`  ✓ ${name}: ${n} nuevas → aviso`)
        await notifyUser(db, f.userId, { title: `${name} publicó ${n >= 50 ? "50+" : n} ${n === 1 ? "oferta nueva" : "ofertas nuevas"}`, body: fresh.slice(0, NAMED).map((j) => j.title).join(" · "), url: "/ofertas?tab=guardados" }).catch(() => 0)
      }
    }
    await db.update(followedCompanies).set({ radarAt: sql`${now.toISOString()}::timestamptz` }).where(and(eq(followedCompanies.userId, f.userId), eq(followedCompanies.companyId, f.companyId)))
  }
  s.opened = await runCandidateBells(db, log)
  return s
}

/**
 * Campana del directorio: si una empresa que la persona sigue ya tiene tablero que leemos (candidata «activa»), se le avisa una sola vez y pasa a «empresas que sigues»
 * (si su tablero es de una plataforma con ficha propia) para que el radar siga avisando de sus ofertas nuevas. El aviso se repite nunca: la marca se borra al avisar.
 */
export async function runCandidateBells(db: Db, log: (l: string) => void = () => {}): Promise<number> {
  const open = await db
    .select({ userId: followedCandidates.userId, candidateId: followedCandidates.candidateId, name: companyCandidates.name, ats: companyCandidates.ats, token: companyCandidates.token })
    .from(followedCandidates)
    .innerJoin(companyCandidates, eq(companyCandidates.id, followedCandidates.candidateId))
    .where(eq(companyCandidates.status, "activa"))
  let n = 0
  for (const f of open) {
    const board = f.ats && f.token ? (await db.select({ id: sourceCompanies.id }).from(sourceCompanies).where(and(eq(sourceCompanies.ats, f.ats), eq(sourceCompanies.token, f.token))).limit(1))[0] : undefined
    if (board) await db.insert(followedCompanies).values({ userId: f.userId, companyId: board.id }).onConflictDoNothing()
    const created = await createNotification(db, { userId: f.userId, kind: "empresa_nueva", ref: `directorio:${f.candidateId}`, title: `${f.name} ya publica ofertas en Sooosh`, body: "Abrió un tablero de empleo que ya leemos. Míralas en Ofertas.", href: "/ofertas" })
    if (created) {
      n++
      log(`  ✓ ${f.name}: tablero abierto → aviso`)
      await notifyUser(db, f.userId, { title: `${f.name} ya publica ofertas en Sooosh`, body: "Abrió un tablero de empleo que ya leemos.", url: "/ofertas" })
    }
    await db.delete(followedCandidates).where(and(eq(followedCandidates.userId, f.userId), eq(followedCandidates.candidateId, f.candidateId)))
  }
  return n
}
