import { eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { profiles } from "@/lib/db/schema"
import { parseAccountResume, type AccountResume } from "@/lib/profile/resume-shape"

export { parseAccountResume, type AccountResume }

export async function getAccountResume(db: Db, userId: string): Promise<AccountResume | null> {
  const [row] = await db.select({ r: profiles.resume }).from(profiles).where(eq(profiles.id, userId)).limit(1)
  return row?.r ? parseAccountResume(row.r) : null
}

/** Guarda el perfil en la cuenta (solo el de la persona). Devuelve si había un perfil donde guardarlo. */
export async function saveAccountResume(db: Db, userId: string, value: AccountResume): Promise<boolean> {
  const rows = await db.update(profiles).set({ resume: value }).where(eq(profiles.id, userId)).returning({ id: profiles.id })
  return rows.length > 0
}
