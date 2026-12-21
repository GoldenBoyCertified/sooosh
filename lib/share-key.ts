import { createHash, randomBytes } from "node:crypto"
import { eq, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { shareKeys } from "@/lib/db/schema"

/** Forma de una clave: descarta basura sin consultar la base. */
export const KEY_FORMAT = /^sk_[A-Za-z0-9_-]{43}$/
export const newKey = () => `sk_${randomBytes(32).toString("base64url")}`
export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex")

/** Crea la clave (anula la anterior). Solo se puede ver en este momento. */
export async function createShareKey(db: Db, userId: string): Promise<string> {
  const key = newKey()
  await db.insert(shareKeys).values({ userId, keyHash: hashKey(key) }).onConflictDoUpdate({ target: shareKeys.userId, set: { keyHash: hashKey(key), createdAt: sql`now()` } })
  return key
}

export async function revokeShareKey(db: Db, userId: string): Promise<void> {
  await db.delete(shareKeys).where(eq(shareKeys.userId, userId))
}

export async function hasShareKey(db: Db, userId: string): Promise<boolean> {
  return (await db.select({ u: shareKeys.userId }).from(shareKeys).where(eq(shareKeys.userId, userId)).limit(1)).length > 0
}

export async function userOfShareKey(db: Db, key: string): Promise<string | null> {
  if (!KEY_FORMAT.test(key)) return null
  const [row] = await db.select({ u: shareKeys.userId }).from(shareKeys).where(eq(shareKeys.keyHash, hashKey(key))).limit(1)
  return row?.u ?? null
}
