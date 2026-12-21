import { NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth/session"
import { addLink } from "@/lib/offer/add-link"

export const maxDuration = 300

const Body = z.object({
  url: z.string().trim().min(4).max(1200),
  /** Lo que la publicación dice de esta oferta: solo se guarda si el enlace no se deja leer. */
  fallback: z.object({ title: z.string().trim().min(3).max(200), text: z.string().max(1500) }).optional(),
  /** Solo mira si es una publicación con varias ofertas; no guarda nada. */
  preview: z.boolean().optional(),
})

/**
 * «Pega cualquier enlace»: si es una oferta, la guarda en la cuenta (armada con reglas, sin IA) y sugiere seguir a su empresa; si es la página de
 * empleo de una empresa, dice qué encontró para que la persona decida seguirla (`POST /api/companies`).
 */
export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return NextResponse.json({ error: "Pega un enlace." }, { status: 400 })
  const result = await addLink(user.id, body.data, request.signal)
  return NextResponse.json(result.body, { status: result.status })
}
