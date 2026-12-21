import { and, eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { discordLinks, shareKeys } from "@/lib/db/schema"
import { hashKey, userOfShareKey } from "@/lib/share-key"

/**
 * Vínculo Discord ↔ Sooosh. Se vincula con la clave del Atajo (solo permite agregar ofertas) y el vínculo vale SOLO mientras esa misma clave exista:
 * anularla o crear otra en Ajustes corta el acceso de Discord al instante.
 */
export async function linkDiscord(db: Db, discordUserId: string, key: string): Promise<boolean> {
  const userId = await userOfShareKey(db, key)
  if (!userId) return false
  await db.delete(discordLinks).where(eq(discordLinks.userId, userId)) // un solo Discord por cuenta
  await db.insert(discordLinks).values({ discordUserId, userId, keyHash: hashKey(key) }).onConflictDoUpdate({ target: discordLinks.discordUserId, set: { userId, keyHash: hashKey(key) } })
  return true
}

export async function userOfDiscord(db: Db, discordUserId: string): Promise<string | null> {
  const [row] = await db
    .select({ u: discordLinks.userId })
    .from(discordLinks)
    .innerJoin(shareKeys, and(eq(shareKeys.userId, discordLinks.userId), eq(shareKeys.keyHash, discordLinks.keyHash)))
    .where(eq(discordLinks.discordUserId, discordUserId))
    .limit(1)
  return row?.u ?? null
}

export async function unlinkDiscord(db: Db, userId: string): Promise<void> {
  await db.delete(discordLinks).where(eq(discordLinks.userId, userId))
}
