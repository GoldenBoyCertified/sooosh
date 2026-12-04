import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { withDb } from "@/lib/db/resilient"
import { getAccountResume, parseAccountResume, saveAccountResume } from "@/lib/profile/resume-account"

/**
 * El perfil de «Your resume» de la cuenta (Juan, 3-dic-2026): `GET` lo lee (`{ account: null }` si nunca se guardó) y `PUT` lo guarda. Siempre el de la persona con sesión, verificada en el servidor.
 * Ruta de sesión (`lib/auth/api-policy.ts`).
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    const account = await withDb((db) => getAccountResume(db, user.id))
    return NextResponse.json({ account }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[resume] leer", e)
    return NextResponse.json({ error: "No se pudo leer tu perfil." }, { status: 502 })
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  const parsed = parseAccountResume(await request.json().catch(() => null))
  if (!parsed) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  try {
    const saved = await withDb((db) => saveAccountResume(db, user.id, parsed))
    return NextResponse.json({ ok: saved })
  } catch (e) {
    console.error("[resume] guardar", e)
    return NextResponse.json({ error: "No se pudo guardar tu perfil." }, { status: 502 })
  }
}
