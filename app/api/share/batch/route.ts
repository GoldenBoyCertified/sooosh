import { z } from "zod"
import { BATCH_MAX, saveAlertJobs } from "@/lib/alerts-batch"
import { RATE_PER_MINUTE } from "@/lib/auth/api-policy"
import { createSharedLimiter } from "@/lib/auth/shared-limit"
import { getDb } from "@/lib/db"
import { notifyUser } from "@/lib/push"
import { userOfShareKey } from "@/lib/share-key"

export const maxDuration = 120

const limiter = createSharedLimiter()
const Body = z.object({ urls: z.array(z.string().max(1200)).min(1).max(BATCH_MAX) })
const fail = (error: string, status: number) => Response.json({ error }, { status })

/** Las ofertas de las alertas de LinkedIn que llegan al correo: las manda el script de Gmail de la persona con su clave. */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?"
  if (!(await limiter(`ip:${ip}`, RATE_PER_MINUTE.pesada)).ok) return fail("Demasiadas peticiones.", 429)
  const userId = await userOfShareKey(getDb(), request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "")
  if (!userId) return fail("La clave no vale.", 401)
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return fail("Faltan los enlaces.", 400)
  const result = await saveAlertJobs(getDb(), userId, body.data.urls)
  const n = result.saved.length
  if (n) await notifyUser(getDb(), userId, { title: n === 1 ? "1 oferta nueva de tus alertas" : `${n} ofertas nuevas de tus alertas`, body: result.saved.slice(0, 3).join(" · "), url: "/ofertas?tab=guardados" }).catch(() => 0)
  return Response.json(result)
}
