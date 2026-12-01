import { NextResponse } from "next/server"
import { z } from "zod"
import { fitSummary } from "@/lib/jobs/fit-summary"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

/** Encaje de una oferta que AÚN NO está guardada (la que la persona acaba de traer del navegador) con su CV. Mismo cálculo y misma respuesta que el de una oferta del buscador; no guarda nada. Sin IA. */
export async function POST(request: Request) {
  const body = z.object({ cv: cvSchema, offer: offerSchema }).safeParse(await request.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  try {
    return NextResponse.json(fitSummary(body.data.cv, body.data.offer), { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[offer/fit]", e)
    return NextResponse.json({ error: "No se pudo calcular el encaje." }, { status: 500 })
  }
}
