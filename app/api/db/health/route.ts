import { NextResponse } from "next/server"
import { dbHealth } from "@/lib/db/resilient"

/**
 * Estado de la conexión con la base y cuántas veces se recreó desde que arrancó el servidor (sin datos personales).
 * Es PÚBLICA y sin sesión: se responde de una caché de 10 s para que nadie pueda agotar las conexiones de la base repitiendo la llamada.
 */
const TTL_MS = 10_000
let cached: { at: number; value: Awaited<ReturnType<typeof dbHealth>> } | null = null
let inflight: Promise<Awaited<ReturnType<typeof dbHealth>>> | null = null

export async function GET() {
  const now = Date.now()
  if (!cached || now - cached.at >= TTL_MS) {
    inflight ??= dbHealth().finally(() => {
      inflight = null
    })
    const value = await inflight
    cached = { at: Date.now(), value }
  }
  return NextResponse.json(cached.value, { headers: { "Cache-Control": "no-store" } })
}
