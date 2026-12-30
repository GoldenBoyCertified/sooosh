import { API_KEY_FORMAT, userOfApiKey } from "@/lib/api-key"
import { RATE_PER_MINUTE } from "@/lib/auth/api-policy"
import { createSharedLimiter } from "@/lib/auth/shared-limit"
import { getDb } from "@/lib/db"
import { realBackend } from "@/lib/mcp/backend"
import { handleRpc } from "@/lib/mcp/server"

export const maxDuration = 60

const limiter = createSharedLimiter()
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { "Cache-Control": "no-store", ...headers } })

/**
 * Servidor MCP (JSON-RPC por HTTP). Sin sesión: se entra con la clave personal del asistente (`Authorization: Bearer sa_…`), creada en Ajustes.
 * Los límites van ANTES de consultar la base (probar claves al azar también tiene tope) y de nuevo por clave una vez verificada.
 */
export async function POST(request: Request) {
  const key = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? ""
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "?"
  if (!(await limiter(`ip:${ip}`, RATE_PER_MINUTE.pesada)).ok) return json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Demasiadas peticiones; espera un minuto." } }, 429, { "Retry-After": "60" })
  const db = getDb()
  const userId = API_KEY_FORMAT.test(key) ? await userOfApiKey(db, key) : null
  if (!userId) return json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "La clave no vale. Crea otra en Sooosh, en Ajustes." } }, 401, { "WWW-Authenticate": "Bearer" })
  if (!(await limiter(`key:${userId}`, RATE_PER_MINUTE.general)).ok) return json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Demasiadas peticiones; espera un minuto." } }, 429, { "Retry-After": "60" })

  const body = await request.json().catch(() => undefined)
  if (body === undefined) return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "El cuerpo no es JSON." } }, 400)
  const backend = realBackend(db, userId, request.signal)
  const batch = Array.isArray(body)
  if (batch && body.length > 10) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Demasiados mensajes en un lote (máximo 10)." } }, 400)
  const replies = (await Promise.all((batch ? body : [body]).map((m) => handleRpc(m, backend)))).filter((r) => r !== null)
  if (!replies.length) return new Response(null, { status: 202 }) // solo notificaciones
  return json(batch ? replies : replies[0])
}

/** Este servidor no abre flujos de eventos: GET no se admite (lo exige el transporte HTTP de MCP). */
export function GET() {
  return new Response("Usa POST con JSON-RPC.", { status: 405, headers: { Allow: "POST" } })
}
