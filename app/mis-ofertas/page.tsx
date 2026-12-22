import type { Metadata } from "next"
import { PageShell } from "@/components/common/page-shell"
import { Suspense } from "react"
import { ListSkeleton } from "@/components/common/list-skeleton"
import { TrackedOffers } from "@/components/tracking/tracked-offers"
import { requireProfile } from "@/lib/auth/session"
import { getDb } from "@/lib/db"
import { listCollections } from "@/lib/tracking/collections"
import { listTrackedOffers } from "@/lib/tracking/store"

export const metadata: Metadata = { title: "Mis ofertas · Sooosh", robots: { index: false, follow: false } }

async function Offers() {
  const { user } = await requireProfile()
  const db = getDb()
  const [offers, collections] = await Promise.all([listTrackedOffers(db, user.id), listCollections(db, user.id)])
  return <TrackedOffers offers={offers} collections={collections} />
}

export default function MisOfertasPage() {
  return (
    <PageShell width="medium" title="Mis ofertas" back={{ href: "/ofertas?tab=guardados" }} className="gap-6">
      <p className="text-xs text-muted-foreground">Guardamos cada oferta completa y revisamos su enlace varias veces al día. Si cierra, te lo marcamos para que no pierdas tiempo.</p>
      <Suspense fallback={<ListSkeleton />}>
        <Offers />
      </Suspense>
    </PageShell>
  )
}
