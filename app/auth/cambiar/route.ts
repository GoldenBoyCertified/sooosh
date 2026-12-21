import { NextResponse } from "next/server"
import { removeAccount, sameOrigin, upsertAccount } from "@/lib/auth/accounts"
import { activate, readLinked, snapshotActive, writeLinked } from "@/lib/auth/linked"

/** Cambia a otra cuenta vinculada en este dispositivo. Solo POST del propio sitio. Responde JSON; la página se recarga entera después. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Petición no permitida." }, { status: 403 })
  const { id } = (await request.json().catch(() => ({}))) as { id?: unknown }
  if (typeof id !== "string") return NextResponse.json({ error: "Falta la cuenta." }, { status: 400 })
  let list = await readLinked()
  const target = list.find((a) => a.id === id)
  if (!target) return NextResponse.json({ error: "Esa cuenta ya no está vinculada." }, { status: 404 })
  // Antes de irse, se guarda la cuenta actual con su token vigente (Supabase lo rota).
  const current = await snapshotActive()
  if (current && current.account.id !== id) list = upsertAccount(list, current.account, id)
  const active = await activate(target)
  if (!active) {
    await writeLinked(removeAccount(list, id))
    return NextResponse.json({ error: "Esa cuenta caducó. Vuelve a entrar con Google.", expired: true }, { status: 401 })
  }
  await writeLinked(upsertAccount(list, active, id))
  return NextResponse.json({ ok: true })
}
