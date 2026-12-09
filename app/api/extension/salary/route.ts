import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { withDb } from "@/lib/db/resilient"
import { parseAccountSalaryRequest } from "@/lib/extension/salary"
import { getAccountSalary, saveAccountSalary } from "@/lib/extension/salary-account"

/**
 * La expectativa salarial de la cuenta para la extensión de formularios (Fase 4b): `GET` la lee y `PUT` la guarda. Siempre la de la persona con sesión, verificada en el servidor.
 * Ruta de sesión (`lib/auth/api-policy.ts`). Es un dato sensible: nunca se registra en los logs.
 */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    const account = await withDb((db) => getAccountSalary(db, user.id))
    return NextResponse.json({ account }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[extension/salary] leer", (e as Error).message)
    return NextResponse.json({ error: "No se pudo leer tu expectativa salarial." }, { status: 502 })
  }
}

export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  const parsed = parseAccountSalaryRequest(await request.json().catch(() => null))
  if (!parsed) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  try {
    const saved = await withDb((db) => saveAccountSalary(db, user.id, parsed))
    return NextResponse.json({ ok: saved, account: parsed })
  } catch (e) {
    console.error("[extension/salary] guardar", (e as Error).message)
    return NextResponse.json({ error: "No se pudo guardar tu expectativa salarial." }, { status: 502 })
  }
}
