import { and, eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { trackedOffers } from "@/lib/db/schema"
import { classifyRole, isTechFamily } from "@/lib/jobs/classify"
import { normalizeSourceUrl } from "@/lib/jobs/url"
import { fetchOffer } from "@/lib/offer/fetch-url"
import { offerFromPage } from "@/lib/offer/from-link"
import { isLinkedInPost, postItems } from "@/lib/offer/post"
import { linkedinPostDate } from "@/lib/linkedin/post-date"
import { saveTrackedOffer } from "@/lib/tracking/store"

import { alertJobUrl, alertPostUrl, BATCH_MAX } from "@/lib/linkedin/urls"

export { alertJobUrl, alertPostUrl, BATCH_MAX }
const PAUSE_MS = 2500

/** `done`: ya no hace falta volver a mandarlas. Las que no están ahí se reintentan en la siguiente pasada. */
export type BatchResult = { saved: string[]; done: string[] }

/** `source`: de dónde vienen (alertas por correo: solo el sector y con la marca «De tus alertas»; archivo de la persona: todo lo que guardó, como ofertas suyas). */
export type BatchSource = "alerta" | "archivo"

export async function saveAlertJobs(db: Db, userId: string, urls: string[], pauseMs = PAUSE_MS, read: typeof fetchOffer = fetchOffer, source: BatchSource = "alerta"): Promise<BatchResult> {
  const out: BatchResult = { saved: [], done: [] }
  let reads = 0
  for (const raw of urls.slice(0, BATCH_MAX)) {
    const post = alertPostUrl(raw)
    const url = post ?? alertJobUrl(raw)
    if (!url) {
      out.done.push(raw)
      continue
    }
    const canon = normalizeSourceUrl(url).url
    const [known] = await db.select({ id: trackedOffers.id }).from(trackedOffers).where(and(eq(trackedOffers.userId, userId), eq(trackedOffers.sourceUrl, canon))).limit(1)
    if (known) {
      out.done.push(raw)
      continue
    }
    if (reads++) await new Promise((r) => setTimeout(r, pauseMs))
    try {
      const page = await read(url)
      // Una publicación con varias ofertas se deja para el selector de la app (aquí no se adivina cuál quieres); la que cerró LinkedIn sin sesión tampoco se puede leer.
      const offer = post && isLinkedInPost(page.finalUrl) && postItems(page.text).length > 1 ? null : offerFromPage(page)
      // Las alertas traen de todo (y quien sigues publica de todo): solo entra lo del sector.
      if (offer && (source === "archivo" || isTechFamily(classifyRole({ title: offer.offer.title }).family))) {
        const res = await saveTrackedOffer(db, userId, { url, ...offer, ...(source === "alerta" ? { origin: "alerta" as const } : {}), postedAt: page.ld?.datePosted ?? linkedinPostDate(url)?.toISOString(), validThrough: page.ld?.validThrough })
        if ("error" in res) continue
        if (res.created) out.saved.push(offer.offer.title)
      }
      out.done.push(raw)
    } catch {
      // LinkedIn frena las lecturas seguidas: queda para la próxima.
    }
  }
  return out
}
