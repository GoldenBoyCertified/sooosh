import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { withDb } from "@/lib/db/resilient"
import { getAccountStories, saveAccountStories } from "@/lib/stories/account"
import { parseStoriesRequest } from "@/lib/stories/shape"

/**
 * El banco de historias de la cuenta: `GET` lo lee y `PUT` lo guarda (reemplaza todo). Siempre el de la persona con sesión, verificada en el servidor.
 * Ruta de sesión (`lib/auth/api-policy.ts`). Son datos personales: nunca se registran en los logs.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    const stories = await withDb((db) => getAccountStories(db, user.id))
    return NextResponse.json({ stories }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[stories] leer", (e as Error).message)
    return NextResponse.json({ error: "No se pudo leer tu banco de historias." }, { status: 502 })
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  const stories = parseStoriesRequest(await request.json().catch(() => null))
  if (!stories) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  try {
    const ok = await withDb((db) => saveAccountStories(db, user.id, stories))
    return NextResponse.json({ ok, stories })
  } catch (e) {
    console.error("[stories] guardar", (e as Error).message)
    return NextResponse.json({ error: "No se pudo guardar tu banco de historias." }, { status: 502 })
  }
}
