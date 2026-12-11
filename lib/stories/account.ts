import { eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { profiles } from "@/lib/db/schema"
import { parseStories, type Story } from "@/lib/stories/shape"

export async function getAccountStories(db: Db, userId: string): Promise<Story[]> {
  const [row] = await db.select({ s: profiles.stories }).from(profiles).where(eq(profiles.id, userId)).limit(1)
  return parseStories(row?.s)
}

/** Guarda el banco de historias de la persona (solo el suyo). Devuelve si había un perfil donde guardarlo. */
export async function saveAccountStories(db: Db, userId: string, stories: Story[]): Promise<boolean> {
  const rows = await db.update(profiles).set({ stories: stories.length ? stories : null }).where(eq(profiles.id, userId)).returning({ id: profiles.id })
  return rows.length > 0
}
