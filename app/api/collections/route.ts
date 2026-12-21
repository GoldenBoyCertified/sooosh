import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { listCollections } from "@/lib/tracking/collections"

/** Las categorías que la persona creó para agrupar sus ofertas (la barra lateral las lista como acceso rápido). */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    return NextResponse.json({ collections: await listCollections(getDb(), user.id) }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[collections]", e)
    return NextResponse.json({ error: "No se pudieron leer tus categorías." }, { status: 502 })
  }
}
