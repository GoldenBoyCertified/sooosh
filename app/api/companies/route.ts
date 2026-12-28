import { NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { OfferError } from "@/lib/offer/fetch-url"
import { addCompany, listCompanies } from "@/lib/sources/companies"
import { detectBoard } from "@/lib/sources/detect"
import { companyDirectory } from "@/lib/sources/directory"
import { followCandidate, followCompany, followedIds, unfollowCandidate, unfollowCompany } from "@/lib/sources/follows"
import { MAX_COMPANIES } from "@/lib/sources/learn"
import { syncCompany } from "@/lib/sources/sync"

export const maxDuration = 300

const Body = z.object({ url: z.string().trim().min(4).max(500), follow: z.boolean().default(false) })
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

const SIGN_IN = () => fail("Necesitas iniciar sesión.", 401)

/** Las empresas que sigue la persona con sesión (pestaña «Guardados»). */
export async function GET() {
  const user = await getCurrentUser()
  if (!user) return SIGN_IN()
  try {
    const db = getDb()
    const [mine, all] = await Promise.all([followedIds(db, user.id), companyDirectory(db)])
    return NextResponse.json({ companies: all.filter((c) => mine.has(c.id)) }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[companies] leer", e)
    return fail("No se pudieron leer tus empresas.", 502)
  }
}

/** Seguir una empresa que ya está en el directorio (desde su ficha). */
export async function PUT(request: Request) {
  const user = await getCurrentUser()
  if (!user) return SIGN_IN()
  const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("id"))
  if (!id.success) return fail("Solicitud inválida.", 400)
  try {
    if (new URL(request.url).searchParams.get("kind") === "directorio") await followCandidate(getDb(), user.id, id.data)
    else await followCompany(getDb(), user.id, id.data)
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error("[companies] seguir", e)
    return fail("No pudimos guardar el cambio.", 502)
  }
}

export async function DELETE(request: Request) {
  const user = await getCurrentUser()
  if (!user) return SIGN_IN()
  const id = z.string().uuid().safeParse(new URL(request.url).searchParams.get("id"))
  if (!id.success) return fail("Solicitud inválida.", 400)
  if (new URL(request.url).searchParams.get("kind") === "directorio") await unfollowCandidate(getDb(), user.id, id.data)
  else await unfollowCompany(getDb(), user.id, id.data)
  return NextResponse.json({ ok: true })
}

/**
 * «Seguir una empresa»: sin `follow` solo dice qué encontró en su página de empleo; con `follow` la suma al directorio común (si falta), trae sus
 * ofertas y la anota como seguida por la persona. Al seguir se vuelve a detectar en el servidor: nunca se confía en una plataforma que mande el navegador.
 */
export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return SIGN_IN()
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return fail("Escribe la dirección de la página de empleo.", 400)
  try {
    const found = await detectBoard(body.data.url)
    if (!found) return fail("No reconocimos una plataforma de empleo en esa página.", 422)
    const db = getDb()
    const list = await listCompanies(db)
    const known = list.find((c) => c.ats === found.ats && c.token.toLowerCase() === found.token.toLowerCase())
    const followed = !!known && (await followedIds(db, user.id)).has(known.id)
    if (!body.data.follow) return NextResponse.json({ found, followed })
    if (!known && !found.sector) return fail("Hoy no tiene vacantes de tu sector.", 422)
    if (!known && list.length >= MAX_COMPANIES) return fail("Se llegó al máximo de empresas seguidas.", 409)
    const { id } = known ?? (await addCompany(db, { ats: found.ats, token: found.token, name: found.name, note: "pedida desde «Seguir una empresa»" }))
    await followCompany(db, user.id, id)
    // Si la lectura falla ahora, la empresa ya quedó en la lista y la tarea automática la reintenta.
    const report = await syncCompany(db, { id, ats: found.ats, token: known?.token ?? found.token, name: known?.name ?? found.name })
    return NextResponse.json({ found, followed: true, created: report.created })
  } catch (e) {
    if (e instanceof OfferError) return fail(e.message, 422)
    console.error("[companies]", e)
    return fail("No pudimos revisar esa empresa. Inténtalo de nuevo.", 500)
  }
}
