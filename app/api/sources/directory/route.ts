import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { candidateDirectory, companyDirectory } from "@/lib/sources/directory"
import { followedCandidateIds, followedIds } from "@/lib/sources/follows"
import { sourceStatuses } from "@/lib/sources/status"
import { createMemo } from "@/lib/util/memo"

/** Lo compartido (estado de las fuentes y fichas de empresas) son ~6 agregaciones sobre todas las ofertas activas (~200 ms cada una) y solo cambia con la sincronización de cada 3 h: 2 minutos en memoria. Lo de cada persona (qué sigue) no se guarda. */
const shared = createMemo<{ sources: Awaited<ReturnType<typeof sourceStatuses>>; companies: Awaited<ReturnType<typeof companyDirectory>>; directory: Awaited<ReturnType<typeof candidateDirectory>> }>({ ttlMs: 120_000, max: 1 })

/** Todo lo de la pestaña «Fuentes»: portales y plataformas con su estado, una ficha por empresa y cuáles sigue la persona. Sin errores técnicos. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    const db = getDb()
    const [{ sources, companies, directory }, followed, bells] = await Promise.all([
      shared("directory", async () => {
        const [sources, companies, directory] = await Promise.all([sourceStatuses(db), companyDirectory(db), candidateDirectory(db)])
        return { sources, companies, directory }
      }),
      followedIds(db, user.id),
      followedCandidateIds(db, user.id),
    ])
    return NextResponse.json({ sources: sources.filter((s) => s.id !== "companies"), companies, directory, followed: [...followed], bells: [...bells] }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[sources directory]", e)
    return NextResponse.json({ error: "No se pudieron leer las fuentes." }, { status: 502 })
  }
}
