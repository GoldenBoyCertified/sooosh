import { NextResponse } from "next/server"
import { getAccountDesign, parseAccountDesign, saveAccountDesign } from "@/lib/ats/design-account"
import { getCurrentUser } from "@/lib/auth/session"
import { withDb } from "@/lib/db/resilient"

/**
 * El diseño de los CV de la cuenta (Juan, 3-dic-2026): `GET` lo lee (`{ account: null }` si nunca se guardó) y `PUT` lo guarda. Siempre el de la persona con sesión, verificada en el servidor; cada campo se valida.
 * Ruta de sesión (`lib/auth/api-policy.ts`).
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    const account = await withDb((db) => getAccountDesign(db, user.id))
    return NextResponse.json({ account }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[design] leer", e)
    return NextResponse.json({ error: "No se pudo leer tu diseño." }, { status: 502 })
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  try {
    const saved = await withDb((db) => saveAccountDesign(db, user.id, parseAccountDesign(body)))
    return NextResponse.json({ ok: saved })
  } catch (e) {
    console.error("[design] guardar", e)
    return NextResponse.json({ error: "No se pudo guardar tu diseño." }, { status: 502 })
  }
}
