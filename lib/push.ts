import { createECDH, createHmac } from "node:crypto"
import { and, eq } from "drizzle-orm"
import { sendNotification } from "web-push"
import type { Db } from "@/lib/db"
import { pushSubscriptions } from "@/lib/db/schema"

/**
 * Las claves VAPID salen del secreto del servidor (derivado con una etiqueta propia): así no hay claves nuevas que configurar. Si ese secreto cambia,
 * cada dispositivo debe activar las notificaciones otra vez.
 */
export function vapidKeys(secret = process.env.AUTH_DEVICE_SECRET ?? ""): { publicKey: string; privateKey: string } {
  if (secret.length < 32) throw new Error("Falta AUTH_DEVICE_SECRET.")
  const d = createHmac("sha256", secret).update("sooosh-vapid-v1").digest()
  const ecdh = createECDH("prime256v1")
  ecdh.setPrivateKey(d)
  return { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: d.toString("base64url") }
}

/** Solo servicios de notificación conocidos: la dirección la manda el navegador y el servidor le escribe. */
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const u = new URL(endpoint)
    return u.protocol === "https:" && !u.port && /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/.test(u.hostname)
  } catch {
    return false
  }
}

export type Notice = { title: string; body: string; url: string }

export async function saveSubscription(db: Db, userId: string, s: { endpoint: string; p256dh: string; auth: string }): Promise<void> {
  await db.insert(pushSubscriptions).values({ userId, ...s }).onConflictDoUpdate({ target: pushSubscriptions.endpoint, set: { userId, p256dh: s.p256dh, auth: s.auth } })
}

export async function removeSubscription(db: Db, userId: string, endpoint: string): Promise<void> {
  await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, userId), eq(pushSubscriptions.endpoint, endpoint)))
}

/** Envía a todos los dispositivos de la persona y devuelve a cuántos llegó al servicio. Las suscripciones muertas se borran. */
export async function notifyUser(db: Db, userId: string, notice: Notice): Promise<number> {
  const subs = await db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId)).limit(10)
  if (!subs.length) return 0
  const vapidDetails = { subject: "https://sooosh.vercel.app", ...vapidKeys() }
  const sent = await Promise.all(
    subs.map(async (s) => {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(notice), { vapidDetails, TTL: 3600, timeout: 8000 })
        return 1
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode
        if (status === 404 || status === 410) await removeSubscription(db, userId, s.endpoint)
        else console.error("[push]", status ?? (e as Error).message)
        return 0
      }
    }),
  )
  return sent.reduce<number>((a, b) => a + b, 0)
}
