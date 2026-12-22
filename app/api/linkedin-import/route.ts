import { z } from "zod"
import { BATCH_MAX, saveAlertJobs } from "@/lib/alerts-batch"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"

export const maxDuration = 120

const Body = z.object({ urls: z.array(z.string().max(1200)).min(1).max(BATCH_MAX) })

/** Importar lo que la persona guardó en LinkedIn (enlaces sacados en su navegador del archivo oficial de sus datos): de a pocas por petición, con pausa entre lecturas. Entran como ofertas suyas. */
export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return Response.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return Response.json({ error: "Faltan los enlaces." }, { status: 400 })
  const result = await saveAlertJobs(getDb(), user.id, body.data.urls, undefined, undefined, "archivo")
  return Response.json(result, { headers: { "Cache-Control": "no-store" } })
}
