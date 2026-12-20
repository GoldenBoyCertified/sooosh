import { NextResponse } from "next/server"
import { z } from "zod"
import { getDb } from "@/lib/db"
import { OfferError } from "@/lib/offer/fetch-url"
import { addCompany, listCompanies } from "@/lib/sources/companies"
import { detectBoard } from "@/lib/sources/detect"
import { MAX_COMPANIES } from "@/lib/sources/learn"
import { syncCompany } from "@/lib/sources/sync"

export const maxDuration = 300

const Body = z.object({ url: z.string().trim().min(4).max(500), follow: z.boolean().default(false) })
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/**
 * «Seguir una empresa»: sin `follow` solo dice qué encontró en su página de empleo; con `follow` la suma al directorio y trae sus ofertas.
 * Al seguir se vuelve a detectar en el servidor: nunca se confía en una plataforma que mande el navegador. No se guarda quién la pidió.
 */
export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return fail("Escribe la dirección de la página de empleo.", 400)
  try {
    const found = await detectBoard(body.data.url)
    if (!found) return fail("No reconocimos una plataforma de empleo en esa página.", 422)
    const db = getDb()
    const list = await listCompanies(db)
    const known = list.find((c) => c.ats === found.ats && c.token.toLowerCase() === found.token.toLowerCase())
    if (!body.data.follow) return NextResponse.json({ found, followed: !!known })
    if (!found.sector) return fail("Hoy no tiene vacantes de tu sector.", 422)
    if (!known && list.length >= MAX_COMPANIES) return fail("Se llegó al máximo de empresas seguidas.", 409)
    const { id } = await addCompany(db, { ats: found.ats, token: known?.token ?? found.token, name: found.name, note: "pedida desde «Seguir una empresa»" })
    const report = await syncCompany(db, { id, ats: found.ats, token: known?.token ?? found.token, name: known?.name ?? found.name })
    // Si la lectura falla ahora, la empresa ya quedó en la lista y la tarea automática la reintenta.
    return NextResponse.json({ found, followed: true, created: report.created })
  } catch (e) {
    if (e instanceof OfferError) return fail(e.message, 422)
    console.error("[companies]", e)
    return fail("No pudimos revisar esa empresa. Inténtalo de nuevo.", 500)
  }
}
