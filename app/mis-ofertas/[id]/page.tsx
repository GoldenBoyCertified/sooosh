import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { ProfileGate } from "@/components/auth/profile-gate"
import { SavedOfferView } from "@/components/offers/offer-import"
import { requireProfile } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { offerCardFor } from "@/lib/jobs/offer-card"
import { listTrackedOffers } from "@/lib/tracking/store"

export const metadata: Metadata = { title: "Oferta guardada · Sooosh", robots: { index: false, follow: false } }

async function Saved({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { user } = await requireProfile()
  const o = (await listTrackedOffers(getDb(), user.id)).find((t) => t.id === id)
  if (!o) notFound()
  const card = offerCardFor(o.offer, o.text, o.sourceUrl)
  return (
    <ProfileGate>
      <SavedOfferView r={{ offer: o.offer, text: o.text, dropped: [], cleaning: { removed: 0 }, card }} url={o.sourceUrl} />
    </ProfileGate>
  )
}

/** Una oferta que la persona agregó por enlace, con la misma vista que una oferta leída: se arma con lo ya guardado (sin leer de nuevo ni usar IA). */
export default function SavedOfferPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-dvh" />}>
      <Saved params={params} />
    </Suspense>
  )
}
