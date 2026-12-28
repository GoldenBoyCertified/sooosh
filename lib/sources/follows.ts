import { and, eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { followedCandidates, followedCompanies } from "@/lib/db/schema"

/** Empresas que sigue cada persona. Siempre con el id de usuario verificado en el servidor. */
export async function followedIds(db: Db, userId: string): Promise<Set<string>> {
  const rows = await db.select({ id: followedCompanies.companyId }).from(followedCompanies).where(eq(followedCompanies.userId, userId))
  return new Set(rows.map((r) => r.id))
}
export async function followCompany(db: Db, userId: string, companyId: string): Promise<void> {
  await db.insert(followedCompanies).values({ userId, companyId }).onConflictDoNothing()
}
export async function unfollowCompany(db: Db, userId: string, companyId: string): Promise<void> {
  await db.delete(followedCompanies).where(and(eq(followedCompanies.userId, userId), eq(followedCompanies.companyId, companyId)))
}

/** Campana del directorio: empresas candidatas (sin tablero aún) que sigue la persona. */
export async function followedCandidateIds(db: Db, userId: string): Promise<Set<string>> {
  const rows = await db.select({ id: followedCandidates.candidateId }).from(followedCandidates).where(eq(followedCandidates.userId, userId))
  return new Set(rows.map((r) => r.id))
}
export async function followCandidate(db: Db, userId: string, candidateId: string): Promise<void> {
  await db.insert(followedCandidates).values({ userId, candidateId }).onConflictDoNothing()
}
export async function unfollowCandidate(db: Db, userId: string, candidateId: string): Promise<void> {
  await db.delete(followedCandidates).where(and(eq(followedCandidates.userId, userId), eq(followedCandidates.candidateId, candidateId)))
}
