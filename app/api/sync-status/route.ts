import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { syncProgress } from "@/lib/sources/progress"

/** ¿Se está actualizando el catálogo de ofertas ahora, y cuánto va? Sin datos personales: lo muestra la barra lateral mientras corre la sincronización. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    return NextResponse.json(await syncProgress(getDb()))
  } catch {
    return NextResponse.json({ running: false, percent: 0, done: 0, total: 0, label: "" })
  }
}
