import { NextResponse } from "next/server"
import { getDb } from "@/lib/db"
import { companyDirectory } from "@/lib/sources/directory"
import { sourceStatuses } from "@/lib/sources/status"

/** Todo lo de la pestaña «Fuentes»: portales y plataformas con su estado, y una ficha por empresa. Sin datos personales ni errores técnicos. */
export async function GET() {
  try {
    const db = getDb()
    const [sources, companies] = await Promise.all([sourceStatuses(db), companyDirectory(db)])
    return NextResponse.json({ sources: sources.filter((s) => s.id !== "companies"), companies }, { headers: { "Cache-Control": "private, max-age=60" } })
  } catch (e) {
    console.error("[sources directory]", e)
    return NextResponse.json({ error: "No se pudieron leer las fuentes." }, { status: 502 })
  }
}
