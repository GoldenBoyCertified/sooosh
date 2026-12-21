import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { RUN_LOG_DAYS, listRunLog } from "@/lib/sources/run-log"

/** Las actualizaciones de ofertas de los últimos días (vista «Registros»). Sin datos personales. */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    return NextResponse.json({ runs: await listRunLog(getDb(), RUN_LOG_DAYS) })
  } catch {
    return NextResponse.json({ error: "No se pudo leer el registro." }, { status: 500 })
  }
}
