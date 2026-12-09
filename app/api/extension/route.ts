import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { withDb } from "@/lib/db/resilient"
import { parseExtensionPrefsRequest } from "@/lib/extension/prefs"
import { getExtensionPrefs, saveExtensionPrefs } from "@/lib/extension/prefs-account"

/**
 * Preferencias de la extensión de formularios de la cuenta (Fase 4a): `GET` las lee y `PUT` las guarda. Siempre las de la persona con sesión, verificada en el servidor.
 * Ruta de sesión (`lib/auth/api-policy.ts`). No devuelve ni guarda datos del CV.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    const prefs = await withDb((db) => getExtensionPrefs(db, user.id))
    return NextResponse.json({ prefs }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[extension] leer", e)
    return NextResponse.json({ error: "No se pudieron leer tus preferencias." }, { status: 502 })
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  const parsed = parseExtensionPrefsRequest(await request.json().catch(() => null))
  if (!parsed) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  try {
    const saved = await withDb((db) => saveExtensionPrefs(db, user.id, parsed))
    return NextResponse.json({ ok: saved, prefs: parsed })
  } catch (e) {
    console.error("[extension] guardar", e)
    return NextResponse.json({ error: "No se pudieron guardar tus preferencias." }, { status: 502 })
  }
}
