import { NextResponse } from "next/server"
import { desc, gte } from "drizzle-orm"
import { getDb } from "@/lib/db"
import { syncRuns } from "@/lib/db/schema"
import { requireAdminAccess } from "@/lib/jobs/admin"
import type { Funnel } from "@/lib/sources/types"

/**
 * «Qué descartamos hoy» (solo administrador): por cada tarea, el embudo de su última corrida (cuántas se descartaron y por qué)
 * con ejemplos de cada motivo, para encontrar ofertas valiosas que nuestras reglas dejan fuera.
 */
export async function GET(request: Request) {
  const denied = await requireAdminAccess(request)
  if (denied) return denied
  try {
    const since = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString()
    const rows = await getDb()
      .select({ target: syncRuns.target, at: syncRuns.finishedAt, funnel: syncRuns.funnel })
      .from(syncRuns)
      .where(gte(syncRuns.startedAt, since))
      .orderBy(desc(syncRuns.startedAt))
      .limit(60)
    const seen = new Set<string>()
    const runs = rows.flatMap((r) => {
      const f = r.funnel as Funnel | null
      if (!f || seen.has(r.target)) return []
      seen.add(r.target)
      return [{ target: r.target, at: r.at, funnel: f }]
    })
    return NextResponse.json({ runs })
  } catch (e) {
    console.error("[sources discards]", e)
    return NextResponse.json({ error: "No se pudo leer lo descartado." }, { status: 502 })
  }
}
