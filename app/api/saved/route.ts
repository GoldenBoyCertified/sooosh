import { NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { offerCardFor } from "@/lib/jobs/offer-card"
import { offerSchema } from "@/lib/schemas/offer"
import { listTrackedOffers } from "@/lib/tracking/store"

/** Las ofertas que la persona guardó (enlace, texto o buscador) con su categoría y su nota, la más nueva primero. La pestaña «Guardados» muestra las de enlace y texto; las del buscador salen de `/api/search`, salvo al filtrar por categoría. */
export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: "Necesitas iniciar sesión." }, { status: 401 })
  try {
    const all = await listTrackedOffers(getDb(), user.id)
    // Con `?id=` se devuelve esa oferta completa (para el panel de detalle de escritorio).
    const one = new URL(request.url).searchParams.get("id")
    if (one) {
      const o = all.find((t) => t.id === one)
      if (!o) return NextResponse.json({ error: "Esa oferta ya no está guardada." }, { status: 404 })
      // Una oferta guardada con datos viejos o incompletos no debe dejar el panel sin salida: se abre con lo que sí tiene (título, empresa y texto).
      const parsed = offerSchema.safeParse(o.offer)
      const offer = parsed.success ? parsed.data : offerSchema.parse({ title: o.title || "Oferta guardada", company: o.company ?? undefined, language: "es" })
      return NextResponse.json({ result: { offer, text: o.text, dropped: [], cleaning: { removed: 0 }, card: offerCardFor(offer, o.text, o.sourceUrl), postedAt: o.postedAt }, url: o.sourceUrl })
    }
    const offers = all
      .map((o) => ({ origin: o.origin, collectionId: o.collectionId, note: o.note, id: o.id, title: o.title, company: o.company, url: o.sourceUrl, status: o.status, savedAt: o.savedAt, postedAt: o.postedAt, validThrough: o.validThrough, closedDetectedAt: o.closedDetectedAt, text: o.text.slice(0, 4000), offer: o.offer }))
    return NextResponse.json({ offers }, { headers: { "Cache-Control": "no-store" } })
  } catch (e) {
    console.error("[saved]", e)
    return NextResponse.json({ error: "No se pudieron leer tus ofertas." }, { status: 502 })
  }
}
