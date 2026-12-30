import { desc, eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { roleRules } from "@/lib/db/schema"
import { cleanWords, getRoleRules, setRoleRules, type RoleRule } from "./role-rules-core"

export * from "./role-rules-core"

const toRule = (r: typeof roleRules.$inferSelect): RoleRule => ({ id: r.id, kind: r.kind as RoleRule["kind"], family: r.family, words: r.words, matchAll: r.matchAll, note: r.note, active: r.active })

export async function listRoleRules(db: Db): Promise<RoleRule[]> {
  return (await db.select().from(roleRules).orderBy(desc(roleRules.createdAt))).map(toRule)
}
/** Carga las reglas activas en memoria; si la base falla, la sincronización sigue con las fijas. */
export async function loadRoleRules(db: Db): Promise<number> {
  try {
    setRoleRules(await listRoleRules(db))
  } catch {
    setRoleRules([])
  }
  return getRoleRules().length
}
export async function addRoleRule(db: Db, r: { kind: "incluir" | "excluir"; family?: string | null; words: string[]; matchAll: boolean; note?: string | null }): Promise<RoleRule> {
  const [row] = await db.insert(roleRules).values({ kind: r.kind, family: r.kind === "incluir" ? (r.family ?? null) : null, words: cleanWords(r.words), matchAll: r.matchAll, note: r.note?.trim() || null }).returning()
  return toRule(row)
}
export const setRoleRuleActive = (db: Db, id: string, active: boolean) => db.update(roleRules).set({ active }).where(eq(roleRules.id, id))
export const deleteRoleRule = (db: Db, id: string) => db.delete(roleRules).where(eq(roleRules.id, id))
