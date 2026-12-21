import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { createShareKey, hasShareKey, revokeShareKey } from "@/lib/share-key"

const denied = () => NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })

export async function GET() {
  const user = await getCurrentUser()
  return user ? NextResponse.json({ active: await hasShareKey(getDb(), user.id) }) : denied()
}

/** Crea (o reemplaza) la clave del Atajo y la devuelve una sola vez. */
export async function POST() {
  const user = await getCurrentUser()
  return user ? NextResponse.json({ key: await createShareKey(getDb(), user.id) }) : denied()
}

export async function DELETE() {
  const user = await getCurrentUser()
  if (!user) return denied()
  await revokeShareKey(getDb(), user.id)
  return NextResponse.json({ active: false })
}
