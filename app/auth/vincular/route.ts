import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { sameOrigin, upsertAccount } from "@/lib/auth/accounts"
import { readLinked, snapshotActive, writeLinked } from "@/lib/auth/linked"
import { createAuthClient } from "@/lib/auth/supabase"

/**
 * «Agregar otra cuenta»: guarda la cuenta actual en la lista y devuelve la dirección de Google (con selector de cuenta). La vuelta es `/auth/callback?vincular=1`.
 * Exige haber marcado «Mantener sesión iniciada» en este dispositivo: sin eso la sesión no es de larga duración y no se vincula.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Petición no permitida." }, { status: 403 })
  const current = await snapshotActive()
  if (!current) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 })
  if (!current.remember) return NextResponse.json({ error: "Activa «Mantener sesión iniciada» en Ajustes para agregar otra cuenta." }, { status: 409 })
  await writeLinked(upsertAccount(await readLinked(), current.account, current.account.id))
  const store = await cookies()
  const supabase = createAuthClient({ getAll: () => store.getAll(), setAll: (list) => list.forEach((c) => store.set(c.name, c.value, c.options)), remember: true })
  const origin = new URL(request.url).origin
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${origin}/auth/callback?remember=1&vincular=1`, queryParams: { prompt: "select_account" }, skipBrowserRedirect: true },
  })
  if (error || !data.url) return NextResponse.json({ error: "No se pudo abrir Google." }, { status: 502 })
  return NextResponse.json({ url: data.url })
}
