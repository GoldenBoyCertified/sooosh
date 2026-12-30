import { createSharedLimiter } from "@/lib/auth/shared-limit"
import { RATE_PER_MINUTE } from "@/lib/auth/api-policy"
import { getDb } from "@/lib/db"
import { addLink } from "@/lib/offer/add-link"
import { userOfShareKey } from "@/lib/share-key"
import { sharedLink } from "@/lib/share-link"
import { notifyUser } from "@/lib/push"
import { shareNotice, shareReply } from "@/lib/share-reply"

export const maxDuration = 60

const limiter = createSharedLimiter()
const text = (body: string, status = 200) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8" } })

/** El Atajo «Guardar en Sooosh»: sin sesión, con la clave personal. Responde texto plano para mostrarlo como notificación. */
export async function POST(request: Request) {
  const key = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? ""
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?"
  // Antes de mirar la base: así probar claves al azar también tiene límite.
  if (!(await limiter(`ip:${ip}`, RATE_PER_MINUTE.pesada)).ok) return text("No se guardó ⚠️ Demasiadas peticiones; espera un minuto.", 429)
  const userId = await userOfShareKey(getDb(), key)
  if (!userId) return text("No se guardó ⚠️ La clave no vale. Crea otra en Sooosh, en Ajustes.", 401)
  const body = (await request.json().catch(() => ({}))) as { url?: unknown; page?: unknown; v?: unknown }
  const link = sharedLink({ texto: typeof body.url === "string" ? body.url : "" })
  if (!link) return text("No se guardó ⚠️ No llegó ningún enlace.", 400)
  const result = await addLink(userId, { url: link, canSendPage: body.v === "2" || body.v === "3", pageText: typeof body.page === "string" ? body.page.slice(0, 20000) : undefined }, request.signal)
  // Con el Atajo v3, si la notificación propia salió, responde «PUSH» y el Atajo no repite la suya.
  const notice = body.v === "3" ? shareNotice(result) : null
  const pushed = notice ? await notifyUser(getDb(), userId, notice).catch(() => 0) : 0
  return text(pushed ? "PUSH" : shareReply(result, link, "https://sooosh.vercel.app"), result.status)
}
