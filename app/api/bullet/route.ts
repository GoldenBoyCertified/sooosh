import { NextResponse } from "next/server"
import { z } from "zod"
import { rewriteBulletWithFigure } from "@/lib/ai/bullet-figure"

export const maxDuration = 120

const body = z.object({ bullet: z.string().min(10).max(600), datum: z.string().min(1).max(200), context: z.string().max(200).optional() })

/** Reescribe UN logro del CV para incluir el dato real que la persona escribió (nunca inventa cifras; ver `lib/ai/bullet-figure.ts`). */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Faltan el logro o tu dato." }, { status: 400 })
  const r = await rewriteBulletWithFigure({ ...parsed.data, signal: request.signal })
  return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } })
}
