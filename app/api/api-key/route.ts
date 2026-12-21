import { NextResponse } from "next/server"
import { apiKeyStatus, createApiKey, revokeApiKey } from "@/lib/api-key"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"

const denied = () => NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })

export async function GET() {
  const user = await getCurrentUser()
  return user ? NextResponse.json(await apiKeyStatus(getDb(), user.id), { headers: { "Cache-Control": "no-store" } }) : denied()
}

/** Crea (o reemplaza) la clave del asistente y la devuelve una sola vez. */
export async function POST() {
  const user = await getCurrentUser()
  return user ? NextResponse.json({ key: await createApiKey(getDb(), user.id) }, { headers: { "Cache-Control": "no-store" } }) : denied()
}

export async function DELETE() {
  const user = await getCurrentUser()
  if (!user) return denied()
  await revokeApiKey(getDb(), user.id)
  return NextResponse.json({ active: false })
}
