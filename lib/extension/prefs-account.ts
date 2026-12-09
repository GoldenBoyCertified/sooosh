import { eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { profiles } from "@/lib/db/schema"
import { parseExtensionPrefs, type ExtensionPrefs } from "@/lib/extension/prefs"

export async function getExtensionPrefs(db: Db, userId: string): Promise<ExtensionPrefs> {
  const [row] = await db.select({ p: profiles.extensionPrefs }).from(profiles).where(eq(profiles.id, userId)).limit(1)
  return parseExtensionPrefs(row?.p)
}

/** Guarda las preferencias en la cuenta (solo las de la persona). Devuelve si había un perfil donde guardarlas. */
export async function saveExtensionPrefs(db: Db, userId: string, value: ExtensionPrefs): Promise<boolean> {
  const rows = await db.update(profiles).set({ extensionPrefs: value }).where(eq(profiles.id, userId)).returning({ id: profiles.id })
  return rows.length > 0
}
