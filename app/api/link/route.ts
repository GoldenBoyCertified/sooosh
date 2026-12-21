import { after, NextResponse } from "next/server"
import { z } from "zod"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { fetchOffer, OfferError, type FetchedOffer } from "@/lib/offer/fetch-url"
import { offerFromPage } from "@/lib/offer/from-link"
import { externalTarget, isLinkedInPost, postItems } from "@/lib/offer/post"
import { offerSchema } from "@/lib/schemas/offer"
import { parseAtsUrl, listCompanies } from "@/lib/sources/companies"
import { detectBoard } from "@/lib/sources/detect"
import { followedIds } from "@/lib/sources/follows"
import { learnFromLinks } from "@/lib/sources/learn"
import { isBoardRoot, normalizeLink } from "@/lib/sources/link"
import { findCompanyBoard } from "@/lib/sources/radar"
import { probeOfferLink } from "@/lib/tracking/liveness"
import { checkOne, saveTrackedOffer } from "@/lib/tracking/store"

export const maxDuration = 300

const Body = z.object({
  url: z.string().trim().min(4).max(1200),
  /** Lo que la publicación dice de esta oferta: solo se guarda si el enlace no se deja leer. */
  fallback: z.object({ title: z.string().trim().min(3).max(200), text: z.string().max(1500) }).optional(),
})
const fail = (error: string, status: number) => NextResponse.json({ error }, { status })
const PASTE = "No pudimos leer esa página. Si es una oferta, pega su texto."

/**
 * «Pega cualquier enlace»: si es una oferta, la guarda en la cuenta (armada con reglas, sin IA) y sugiere seguir a su empresa; si es la página de
 * empleo de una empresa, dice qué encontró para que la persona decida seguirla (`POST /api/companies`).
 */
export async function POST(request: Request) {
  const user = await getCurrentUser()
  if (!user) return fail("Necesitas iniciar sesión.", 401)
  const body = Body.safeParse(await request.json().catch(() => null))
  if (!body.success) return fail("Pega un enlace.", 400)
  let url = normalizeLink(body.data.url)
  const { fallback } = body.data
  try {
    const db = getDb()
    const isFollowed = async (ats: string, token: string) => {
      const known = (await listCompanies(db)).find((c) => c.ats === ats && c.token.toLowerCase() === token.toLowerCase())
      return !!known && (await followedIds(db, user.id)).has(known.id)
    }

    let page: FetchedOffer | null = null
    let pageError: OfferError | null = null
    if (!isBoardRoot(url)) {
      try {
        page = await fetchOffer(url, { signal: request.signal })
        const target = externalTarget(page)
        if (target) {
          url = normalizeLink(target)
          page = null
          page = await fetchOffer(url, { signal: request.signal })
        }
      } catch (e) {
        if (!(e instanceof OfferError)) throw e
        pageError = e
      }
    }
    const items = page && isLinkedInPost(page.finalUrl) ? postItems(page.text) : []
    if (items.length) return NextResponse.json({ kind: "post", items })

    // Una oferta es una página con datos de oferta, o la dirección de una oferta suelta en un sitio conocido.
    const looksLikeOffer = !!page && (page.method === "json-ld" || isLinkedInPost(page.finalUrl) || !!parseAtsUrl(url) || /linkedin\.com\/jobs\/view|[?&](jk|vjk)=|\/(jobs?|empleos?|vacantes?|ofertas?|careers?)\/[^/?]*\d/i.test(url))
    const read = looksLikeOffer && page ? offerFromPage(page) : null
    if (read) {
      // De una publicación se guarda su dirección larga sin parámetros (LinkedIn añade un identificador de quien comparte).
      const link = isLinkedInPost(page?.finalUrl) ? page!.finalUrl!.split("?")[0] : url
      const saved = await saveTrackedOffer(db, user.id, { url: link, ...read, postedAt: page?.ld?.datePosted, validThrough: page?.ld?.validThrough })
      if ("error" in saved) return fail(saved.error === "limit" ? "Llegaste al máximo de ofertas guardadas." : "Ese enlace no es válido.", 422)
      if (saved.created) after(() => checkOne(db, saved.id, (u) => probeOfferLink(u)).catch(() => {}))
      await learnFromLinks(db, [url]).catch(() => [])
      const company = read.offer.company ?? null
      const direct = parseAtsUrl(url)
      const board = direct ? await detectBoard(url).then((f) => (f ? { ...f, url } : null)).catch(() => null) : company ? await findCompanyBoard(company).catch(() => null) : null
      const suggestion = board && !(await isFollowed(board.ats, board.token)) ? board : null
      return NextResponse.json({ kind: "offer", created: saved.created, title: read.offer.title, company, suggestion })
    }

    if (fallback) {
      const offer = offerSchema.parse({ title: fallback.title, language: "es", yearsExperience: null, requirements: [], niceToHave: [], responsibilities: [], tools: [] })
      const saved = await saveTrackedOffer(db, user.id, { url, offer, text: fallback.text })
      if ("error" in saved) return fail(saved.error === "limit" ? "Llegaste al máximo de ofertas guardadas." : "Ese enlace no es válido.", 422)
      return NextResponse.json({ kind: "offer", created: saved.created, partial: true, title: offer.title, company: null, suggestion: null })
    }

    const found = await detectBoard(url).catch((e) => {
      if (e instanceof OfferError) return null
      throw e
    })
    if (found) return NextResponse.json({ kind: "company", found: { ...found, url }, followed: await isFollowed(found.ats, found.token) })
    return fail(pageError?.message ?? PASTE, 422)
  } catch (e) {
    if (e instanceof OfferError) return fail(e.message, 422)
    console.error("[link]", e)
    return fail("No pudimos revisar ese enlace. Inténtalo de nuevo.", 500)
  }
}
