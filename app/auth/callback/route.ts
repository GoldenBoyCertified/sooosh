import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { LAST_USER_COOKIE, LAST_USER_MAX_AGE, encodeLastUser } from "@/lib/auth/last-user"
import { registerDevice } from "@/lib/auth/session"
import { readLinked, writeLinked } from "@/lib/auth/linked"
import { upsertAccount } from "@/lib/auth/accounts"
import { createAuthClient } from "@/lib/auth/supabase"
import { PENDING_COOKIE, pendingPath } from "@/lib/share-link"

/** Vuelta de Google: canjea el código por la sesión y registra este dispositivo (con su cookie firmada). */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get("code")
  const remember = url.searchParams.get("remember") === "1"
  const fail = () => NextResponse.redirect(new URL("/login?error=google", url.origin))
  if (!code) return fail()
  const store = await cookies()
  const supabase = createAuthClient({ getAll: () => store.getAll(), setAll: (list) => list.forEach((c) => store.set(c.name, c.value, c.options)), remember })
  const { data, error } = await supabase.auth.exchangeCodeForSession(code)
  if (error || !data.user) return fail()
  let deviceValue = ""
  try {
    deviceValue = await registerDevice(data.user.id, remember)
  } catch (e) {
    console.error("[auth] no se pudo registrar el dispositivo", e)
    await supabase.auth.signOut({ scope: "local" })
    return NextResponse.redirect(new URL("/login?error=dispositivo", url.origin))
  }
  // Si venía de «Agregar otra cuenta», la cuenta nueva también queda en la lista (con la anterior).
  if (url.searchParams.get("vincular") === "1" && remember && data.session) {
    const m = (data.user.user_metadata ?? {}) as { full_name?: string; name?: string }
    const mail = data.user.email ?? ""
    const account = { id: data.user.id, name: m.full_name ?? m.name ?? mail.split("@")[0], email: mail, device: deviceValue, refresh: data.session.refresh_token }
    await writeLinked(upsertAccount(await readLinked(), account, account.id))
  }
  // Para ofrecer «Continuar como …» la próxima vez en este dispositivo.
  const meta = (data.user.user_metadata ?? {}) as { full_name?: string; name?: string }
  const email = data.user.email ?? ""
  if (email) store.set(LAST_USER_COOKIE, encodeLastUser({ name: meta.full_name ?? meta.name ?? email.split("@")[0], email }), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: LAST_USER_MAX_AGE })
  const pending = pendingPath(store.get(PENDING_COOKIE)?.value)
  if (pending) store.delete(PENDING_COOKIE)
  return NextResponse.redirect(new URL(pending ?? "/", url.origin))
}
