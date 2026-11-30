import { NextResponse } from "next/server"
import { aiStatus } from "@/lib/ai/status"

/** ¿Se puede leer un CV ahora mismo? Solo dice sí o no (y la razón): nunca la dirección ni el modelo. */
export async function GET() {
  const s = await aiStatus()
  return NextResponse.json(s, { headers: { "Cache-Control": "no-store" } })
}
