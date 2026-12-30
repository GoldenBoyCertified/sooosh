import { NextResponse } from "next/server"
import { z } from "zod"
import { eq } from "drizzle-orm"
import { getDb } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import { requireAdminAccess } from "@/lib/jobs/admin"
import { FAMILIES } from "@/lib/jobs/classify"
import { addRoleRule, cleanWords, deleteRoleRule, listRoleRules, ruleMatches, setRoleRuleActive } from "@/lib/jobs/role-rules"
import { fold } from "@/lib/keywords/normalize"

/** Reglas de cargos editables (solo administrador): listar, vista previa, crear, activar/desactivar y borrar. */
const familyKeys = Object.keys(FAMILIES) as [string, ...string[]]
const ruleSchema = z.object({
  kind: z.enum(["incluir", "excluir"]),
  family: z.enum(familyKeys).optional(),
  words: z.array(z.string().max(40)).min(1).max(12),
  matchAll: z.boolean().default(true),
  note: z.string().trim().max(200).optional(),
})

export async function GET(request: Request) {
  const denied = await requireAdminAccess(request)
  if (denied) return denied
  try {
    return NextResponse.json({ rules: await listRoleRules(getDb()), families: FAMILIES })
  } catch (e) {
    console.error("[role-rules GET]", e)
    return NextResponse.json({ error: "No se pudieron leer las reglas." }, { status: 502 })
  }
}

export async function POST(request: Request) {
  const denied = await requireAdminAccess(request)
  if (denied) return denied
  const body = (await request.json().catch(() => null)) as { preview?: boolean } | null
  const p = ruleSchema.safeParse(body)
  if (!p.success) return NextResponse.json({ error: "Revisa las palabras (1 a 8) y, si incluyes, la familia." }, { status: 400 })
  const words = cleanWords(p.data.words)
  if (!words.length) return NextResponse.json({ error: "Escribe al menos una palabra de 2 letras o más." }, { status: 400 })
  if (p.data.kind === "incluir" && !p.data.family) return NextResponse.json({ error: "Elige la familia a la que pertenece." }, { status: 400 })
  try {
    const db = getDb()
    if (body?.preview) {
      // Vista previa: cuántas ofertas activas hoy contienen esas palabras en el título, con tres ejemplos.
      const rule = { words, matchAll: p.data.matchAll }
      const rows = await db.select({ title: jobs.title }).from(jobs).where(eq(jobs.status, "activa")).limit(20000)
      const hits = rows.filter((r) => ruleMatches(rule, fold(r.title)))
      return NextResponse.json({ words, total: hits.length, examples: hits.slice(0, 3).map((h) => h.title) })
    }
    return NextResponse.json({ rule: await addRoleRule(db, { ...p.data, words }) })
  } catch (e) {
    console.error("[role-rules POST]", e)
    return NextResponse.json({ error: "No se pudo guardar la regla." }, { status: 502 })
  }
}

const patchSchema = z.object({ id: z.string().uuid(), active: z.boolean().optional(), remove: z.boolean().optional() })
export async function PATCH(request: Request) {
  const denied = await requireAdminAccess(request)
  if (denied) return denied
  const p = patchSchema.safeParse(await request.json().catch(() => null))
  if (!p.success) return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 })
  try {
    const db = getDb()
    if (p.data.remove) await deleteRoleRule(db, p.data.id)
    else if (typeof p.data.active === "boolean") await setRoleRuleActive(db, p.data.id, p.data.active)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error("[role-rules PATCH]", e)
    return NextResponse.json({ error: "No se pudo actualizar la regla." }, { status: 502 })
  }
}
