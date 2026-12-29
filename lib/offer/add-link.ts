import { linkedinPostDate } from "@/lib/linkedin/post-date"
import { after } from "next/server"
import { getDb } from "@/lib/db"
import { fetchOffer, OfferError, type FetchedOffer } from "@/lib/offer/fetch-url"
import { offerFromPage } from "@/lib/offer/from-link"
import { externalTarget, isLinkedInPost, postItems, trimPageText } from "@/lib/offer/post"
import { refineTitle } from "@/lib/jobs/title"
import { offerSchema } from "@/lib/schemas/offer"
import { parseAtsUrl, listCompanies } from "@/lib/sources/companies"
import { detectBoard } from "@/lib/sources/detect"
import { followedIds } from "@/lib/sources/follows"
import { learnFromLinks } from "@/lib/sources/learn"
import { isBoardRoot, normalizeLink } from "@/lib/sources/link"
import { findCompanyBoard } from "@/lib/sources/radar"
import { probeOfferLink } from "@/lib/tracking/liveness"
import { checkOne, saveTrackedOffer } from "@/lib/tracking/store"
import type { PostItem } from "./post"

const PASTE = "No pudimos leer esa página. Si es una oferta, pega su texto."

export type AddInput = { url: string; fallback?: { title: string; text: string } }
export type AddResult = { status: number; body: Record<string, unknown> & { kind?: "offer" | "company" | "post"; needsPage?: boolean; error?: string; created?: boolean; title?: string; company?: string | null; items?: PostItem[] } }

const ok = (body: AddResult["body"]): AddResult => ({ status: 200, body })
const fail = (error: string, status: number): AddResult => ({ status, body: { error } })

/** Lee un enlace y, si es una oferta, la guarda en la cuenta `userId`. `preview`: no guarda nada, solo dice si es una publicación con varias ofertas. */
export async function addLink(userId: string, input: AddInput & { preview?: boolean; /** texto de la página que la persona está viendo */ pageText?: string; /** quien llama puede mandarlo si hace falta */ canSendPage?: boolean }, signal?: AbortSignal): Promise<AddResult> {
  let url = normalizeLink(input.url)
  const { fallback, preview } = input
  // Un enlace que no se puede ni interpretar (p. ej. «javascript:…» o con un puerto roto) es un error de la persona, no del servidor.
  try {
    const u = new URL(url)
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) throw new Error("no http")
  } catch {
    return fail("Ese enlace no es válido.", 422)
  }
  try {
    const db = getDb()
    const isFollowed = async (ats: string, token: string) => {
      const known = (await listCompanies(db)).find((c) => c.ats === ats && c.token.toLowerCase() === token.toLowerCase())
      return !!known && (await followedIds(db, userId)).has(known.id)
    }

    let page: FetchedOffer | null = null
    let pageError: OfferError | null = null
    if (!isBoardRoot(url)) {
      try {
        page = await fetchOffer(url, { signal: signal })
        const target = externalTarget(page)
        if (target) {
          url = normalizeLink(target)
          page = null
          page = await fetchOffer(url, { signal: signal })
        }
      } catch (e) {
        if (!(e instanceof OfferError)) throw e
        pageError = e
      }
    }
    const items = page && isLinkedInPost(page.finalUrl) ? postItems(page.text) : []
    if (items.length) return ok({ kind: "post", items })
    if (preview) return ok({})

    // LinkedIn cierra algunas publicaciones sin sesión: se usa el texto que la persona ya está viendo (nunca su sesión).
    if (!page && /(^|\.)linkedin\.com$/.test(new URL(url).hostname)) {
      const seen = trimPageText(input.pageText ?? "")
      // Sin la página, el título sale de la primera línea corta del texto que la persona está viendo (en «jobs/view» es el cargo).
      const headline = seen.split("\n").map((l) => l.trim()).find((l) => l.length >= 4 && l.length <= 120)
      if (seen) page = { text: seen, method: "site", finalUrl: url, title: isLinkedInPost(url) ? undefined : headline ? refineTitle(headline).title : undefined }
      else if (input.canSendPage && pageError?.code === "login_required") return ok({ needsPage: true })
    }

    // Una oferta es una página con datos de oferta, o la dirección de una oferta suelta en un sitio conocido.
    const looksLikeOffer = !!page && (page.method === "json-ld" || isLinkedInPost(page.finalUrl) || !!parseAtsUrl(url) || /linkedin\.com\/jobs\/view|[?&](jk|vjk)=|\/(jobs?|empleos?|vacantes?|ofertas?|careers?)\/[^/?]*\d/i.test(url))
    const read = looksLikeOffer && page ? offerFromPage(page) : null
    if (read) {
      // De una publicación se guarda su dirección larga sin parámetros (LinkedIn añade un identificador de quien comparte).
      const link = isLinkedInPost(page?.finalUrl) ? page!.finalUrl!.split("?")[0] : url
      const saved = await saveTrackedOffer(db, userId, { url: link, ...read, postedAt: page?.ld?.datePosted ?? linkedinPostDate(link)?.toISOString(), validThrough: page?.ld?.validThrough })
      if ("error" in saved) return fail(saved.error === "limit" ? "Llegaste al máximo de ofertas guardadas." : "Ese enlace no es válido.", 422)
      if (saved.created) after(() => checkOne(db, saved.id, (u) => probeOfferLink(u)).catch(() => {}))
      await learnFromLinks(db, [url]).catch(() => [])
      const company = read.offer.company ?? null
      const direct = parseAtsUrl(url)
      const board = direct ? await detectBoard(url).then((f) => (f ? { ...f, url } : null)).catch(() => null) : company ? await findCompanyBoard(company).catch(() => null) : null
      const suggestion = board && !(await isFollowed(board.ats, board.token)) ? board : null
      return ok({ kind: "offer", created: saved.created, title: read.offer.title, company, suggestion })
    }

    if (fallback) {
      const offer = offerSchema.parse({ title: fallback.title, language: "es", yearsExperience: null, requirements: [], niceToHave: [], responsibilities: [], tools: [] })
      const saved = await saveTrackedOffer(db, userId, { url, offer, text: fallback.text, postedAt: linkedinPostDate(url)?.toISOString() })
      if ("error" in saved) return fail(saved.error === "limit" ? "Llegaste al máximo de ofertas guardadas." : "Ese enlace no es válido.", 422)
      return ok({ kind: "offer", created: saved.created, partial: true, title: offer.title, company: null, suggestion: null })
    }

    const found = await detectBoard(url).catch((e) => {
      if (e instanceof OfferError) return null
      throw e
    })
    if (found) return ok({ kind: "company", found: { ...found, url }, followed: await isFollowed(found.ats, found.token) })
    return fail(pageError?.message ?? PASTE, 422)
  } catch (e) {
    if (e instanceof OfferError) return fail(e.message, 422)
    console.error("[link]", e)
    return fail("No pudimos revisar ese enlace. Inténtalo de nuevo.", 500)
  }
}
