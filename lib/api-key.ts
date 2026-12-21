import { createHash, randomBytes } from "node:crypto"
import { eq, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { apiKeys } from "@/lib/db/schema"

/** Forma de la clave del asistente (`sa_` + 43 caracteres): descarta basura sin consultar la base. Distinta de la del Atajo (`sk_`) a propósito. */
export const API_KEY_FORMAT = /^sa_[A-Za-z0-9_-]{43}$/
export const newApiKey = () => `sa_${randomBytes(32).toString("base64url")}`
export const hashApiKey = (key: string) => createHash("sha256").update(key).digest("hex")

/** Crea la clave (anula la anterior). Solo se puede ver en este momento. */
export async function createApiKey(db: Db, userId: string): Promise<string> {
  const key = newApiKey()
  await db.insert(apiKeys).values({ userId, keyHash: hashApiKey(key) }).onConflictDoUpdate({ target: apiKeys.userId, set: { keyHash: hashApiKey(key), createdAt: sql`now()`, lastUsedAt: null } })
  return key
}

export async function revokeApiKey(db: Db, userId: string): Promise<void> {
  await db.delete(apiKeys).where(eq(apiKeys.userId, userId))
}

export async function apiKeyStatus(db: Db, userId: string): Promise<{ active: boolean; createdAt: string | null; lastUsedAt: string | null }> {
  const [row] = await db.select({ c: apiKeys.createdAt, l: apiKeys.lastUsedAt }).from(apiKeys).where(eq(apiKeys.userId, userId)).limit(1)
  return { active: !!row, createdAt: row?.c ?? null, lastUsedAt: row?.l ?? null }
}

/** La persona dueña de la clave (y anota el último uso, para que vea en Ajustes si alguien la usa). */
export async function userOfApiKey(db: Db, key: string): Promise<string | null> {
  if (!API_KEY_FORMAT.test(key)) return null
  const [row] = await db.update(apiKeys).set({ lastUsedAt: sql`now()` }).where(eq(apiKeys.keyHash, hashApiKey(key))).returning({ u: apiKeys.userId })
  return row?.u ?? null
}
