import { NextResponse } from "next/server"
import { removeAccount, sameOrigin } from "@/lib/auth/accounts"
import { activate, readLinked, revokeLinked, writeLinked } from "@/lib/auth/linked"
import { getCurrentUser, signOutThisDevice } from "@/lib/auth/session"

/**
 * Cierra la sesión de este dispositivo. Solo POST (un enlace o una imagen ajena no puede cerrarla).
 * Con varias cuentas vinculadas, cierra la activa y pasa a otra; `?todas=1` cierra y revoca todas.
 */
export async function POST(request: Request) {
  const url = new URL(request.url)
  const user = await getCurrentUser()
  let list = await readLinked()
  if (url.searchParams.get("todas") === "1" && sameOrigin(request)) {
    await Promise.all(list.map(revokeLinked))
    await writeLinked([])
    await signOutThisDevice()
    return NextResponse.redirect(new URL("/login", request.url), 303)
  }
  if (user) list = removeAccount(list, user.id)
  await signOutThisDevice()
  for (const next of list) {
    const active = await activate(next)
    if (active) {
      await writeLinked(list.map((a) => (a.id === active.id ? active : a)))
      return NextResponse.redirect(new URL("/", request.url), 303)
    }
    list = removeAccount(list, next.id)
  }
  await writeLinked(list)
  return NextResponse.redirect(new URL("/login", request.url), 303)
}
