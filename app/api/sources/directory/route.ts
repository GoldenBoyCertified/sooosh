import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { companyDirectory } from "@/lib/sources/directory"
import { followedIds } from "@/lib/sources/follows"
import { sourceStatuses } from "@/lib/sources/status"

/** Todo lo de la pestaña «Fuentes»: portales y plataformas con su estado, una ficha por empresa y cuáles sigue la persona. Sin errores técnicos. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    const db = getDb()
    const [sources, companies, followed] = await Promise.all([sourceStatuses(db), companyDirectory(db), followedIds(db, user.id)])
    return NextResponse.json({ sources: sources.filter((s) => s.id !== "companies"), companies, followed: [...followed] }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[sources directory]", e)
    return NextResponse.json({ error: "No se pudieron leer las fuentes." }, { status: 502 })
  }
}
