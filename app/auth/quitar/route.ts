import { NextResponse } from "next/server"
import { removeAccount, sameOrigin } from "@/lib/auth/accounts"
import { readLinked, revokeLinked, writeLinked } from "@/lib/auth/linked"

/** «Quitar cuenta»: la saca de la lista de este dispositivo y revoca su dispositivo. No borra sus datos. (La cuenta activa se quita cerrando sesión.) */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Petición no permitida." }, { status: 403 })
  const { id } = (await request.json().catch(() => ({}))) as { id?: unknown }
  const list = await readLinked()
  const target = typeof id === "string" ? list.find((a) => a.id === id) : undefined
  if (!target) return NextResponse.json({ ok: true })
  await revokeLinked(target)
  await writeLinked(removeAccount(list, target.id))
  return NextResponse.json({ ok: true })
}
