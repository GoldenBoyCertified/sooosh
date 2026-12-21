import { createLimiter } from "@/lib/auth/rate-limit"
import { RATE_PER_MINUTE } from "@/lib/auth/api-policy"
import { getDb } from "@/lib/db"
import { addLink } from "@/lib/offer/add-link"
import { userOfShareKey } from "@/lib/share-key"
import { sharedLink } from "@/lib/share-link"
import { shareReply } from "@/lib/share-reply"

export const maxDuration = 60

const limiter = createLimiter()
const text = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } })

/** El Atajo «Guardar en Sooosh»: sin sesión, con la clave personal. Responde texto plano para mostrarlo como notificación. */
export async function POST(request: Request) {
  const key = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? ""
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?"
  // Antes de mirar la base: así probar claves al azar también tiene límite.
  if (!limiter(`ip:${ip}`, RATE_PER_MINUTE.pesada).ok) return text("No se pudo guardar. Demasiadas peticiones; espera un minuto.", 429)
  const userId = await userOfShareKey(getDb(), key)
  if (!userId) return text("No se pudo guardar: la clave no vale. Crea otra en Sooosh, en «Guardar desde el teléfono».", 401)
  const body = (await request.json().catch(() => ({}))) as { url?: unknown }
  const link = sharedLink({ texto: typeof body.url === "string" ? body.url : "" })
  if (!link) return text("No se pudo guardar: no llegó ningún enlace.", 400)
  const result = await addLink(userId, { url: link }, request.signal)
  return text(shareReply(result, link, "https://sooosh.vercel.app"), result.status)
}
