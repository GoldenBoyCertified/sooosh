import "server-only"
import { cookies } from "next/headers"
import { and, eq, isNull } from "drizzle-orm"
import { getDb } from "@/lib/db"
import { trustedDevices } from "@/lib/db/schema"
import { ACCOUNTS_COOKIE, ACCOUNTS_MAX_AGE, openAccounts, sealAccounts, type LinkedAccount } from "./accounts"
import { DEVICE_COOKIE, deviceCookieOptions, verifyDevice } from "./device"
import { LAST_USER_COOKIE, LAST_USER_MAX_AGE, encodeLastUser } from "./last-user"
import { createAuthClient } from "./supabase"

/** Varias cuentas por dispositivo (docs/PLAN-VARIAS-CUENTAS.md). Solo desde rutas o acciones: escribe cookies. */

export async function readLinked(): Promise<LinkedAccount[]> {
  return openAccounts((await cookies()).get(ACCOUNTS_COOKIE)?.value)
}

export async function writeLinked(list: LinkedAccount[]): Promise<void> {
  const store = await cookies()
  if (list.length === 0) return void store.delete(ACCOUNTS_COOKIE)
  store.set(ACCOUNTS_COOKIE, await sealAccounts(list), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: ACCOUNTS_MAX_AGE })
}

async function client(remember: boolean) {
  const store = await cookies()
  return createAuthClient({ getAll: () => store.getAll(), setAll: (list) => list.forEach((c) => store.set(c.name, c.value, c.options)), remember })
}

/** La cuenta activa tal como está AHORA (con el token de renovación vigente), lista para guardarse. `null` sin sesión, o si no se marcó «Mantener sesión iniciada» (no se vincula). */
export async function snapshotActive(): Promise<{ account: LinkedAccount; remember: boolean } | null> {
  const store = await cookies()
  const raw = store.get(DEVICE_COOKIE)?.value
  const device = await verifyDevice(raw)
  if (!device || !raw) return null
  const supabase = await client(device.remember)
  const { data } = await supabase.auth.getSession()
  const session = data.session
  if (!session || session.user.id !== device.userId) return null
  const meta = (session.user.user_metadata ?? {}) as { full_name?: string; name?: string }
  const email = session.user.email ?? ""
  const account: LinkedAccount = { id: device.userId, name: meta.full_name ?? meta.name ?? email.split("@")[0], email, device: raw, refresh: session.refresh_token }
  return { account, remember: device.remember }
}

/** Pasa a una cuenta vinculada: renueva su sesión con su token y reemplaza las cookies. Devuelve la cuenta con el token rotado, o `null` si ya no sirve (caducó o se revocó). */
export async function activate(acc: LinkedAccount): Promise<LinkedAccount | null> {
  const device = await verifyDevice(acc.device)
  if (!device || device.userId !== acc.id) return null
  const [row] = await getDb()
    .select({ id: trustedDevices.id })
    .from(trustedDevices)
    .where(and(eq(trustedDevices.id, device.id), eq(trustedDevices.userId, device.userId), isNull(trustedDevices.revokedAt)))
    .limit(1)
  if (!row) return null
  const supabase = await client(device.remember)
  const { data, error } = await supabase.auth.refreshSession({ refresh_token: acc.refresh })
  if (error || !data.session || data.session.user.id !== acc.id) return null
  const store = await cookies()
  store.set(DEVICE_COOKIE, acc.device, deviceCookieOptions(device.remember, device.expiresAt))
  if (acc.email) store.set(LAST_USER_COOKIE, encodeLastUser({ name: acc.name || acc.email.split("@")[0], email: acc.email }), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: LAST_USER_MAX_AGE })
  return { ...acc, refresh: data.session.refresh_token }
}

/** Revoca en la base el dispositivo de una cuenta vinculada (al quitarla o al cerrar todas las sesiones). */
export async function revokeLinked(acc: LinkedAccount): Promise<void> {
  const device = await verifyDevice(acc.device)
  if (!device) return
  await getDb().update(trustedDevices).set({ revokedAt: new Date().toISOString() }).where(and(eq(trustedDevices.id, device.id), eq(trustedDevices.userId, acc.id)))
}
