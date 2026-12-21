import { and, eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { trackedOffers } from "@/lib/db/schema"
import { classifyRole, isTechFamily } from "@/lib/jobs/classify"
import { normalizeSourceUrl } from "@/lib/jobs/url"
import { fetchOffer } from "@/lib/offer/fetch-url"
import { offerFromPage } from "@/lib/offer/from-link"
import { saveTrackedOffer } from "@/lib/tracking/store"

export const BATCH_MAX = 8
const PAUSE_MS = 2500

/** Solo vacantes de LinkedIn, en su forma corta (los correos las traen con rastreo y por `/comm/`). */
export function alertJobUrl(raw: string): string | null {
  const id = raw.match(/^https?:\/\/(?:[\w-]+\.)?linkedin\.com\/(?:comm\/)?jobs\/view\/(?:[\w%-]*-)?(\d{6,})/i)?.[1]
  return id ? `https://www.linkedin.com/jobs/view/${id}/` : null
}

/** `done`: ya no hace falta volver a mandarlas. Las que no están ahí se reintentan en la siguiente pasada. */
export type BatchResult = { saved: string[]; done: string[] }

export async function saveAlertJobs(db: Db, userId: string, urls: string[], pauseMs = PAUSE_MS, read: typeof fetchOffer = fetchOffer): Promise<BatchResult> {
  const out: BatchResult = { saved: [], done: [] }
  let reads = 0
  for (const raw of urls.slice(0, BATCH_MAX)) {
    const url = alertJobUrl(raw)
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
      const offer = offerFromPage(page)
      // Las alertas traen de todo: solo entra lo del sector.
      if (offer && isTechFamily(classifyRole({ title: offer.offer.title }).family)) {
        const res = await saveTrackedOffer(db, userId, { url, ...offer, origin: "alerta", postedAt: page.ld?.datePosted, validThrough: page.ld?.validThrough })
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
