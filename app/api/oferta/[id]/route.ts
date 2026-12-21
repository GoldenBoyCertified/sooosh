import { NextResponse } from "next/server"
import { z } from "zod"
import { withDb } from "@/lib/db/resilient"
import { getJobCard } from "@/lib/jobs/search"

/** El detalle de una oferta del buscador para el panel derecho de escritorio (la misma que carga `/ofertas/[id]`). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: "Oferta no encontrada." }, { status: 404 })
  try {
    const job = await withDb((db) => getJobCard(db, id))
    return job ? NextResponse.json({ job }) : NextResponse.json({ error: "Esa oferta ya no está disponible." }, { status: 404 })
  } catch (e) {
    console.error("[oferta]", e)
    return NextResponse.json({ error: "No se pudo abrir la oferta." }, { status: 502 })
  }
}
