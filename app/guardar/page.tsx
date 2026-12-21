import type { Metadata } from "next"
import { Suspense } from "react"
import { ProfileGate } from "@/components/auth/profile-gate"
import { ListSkeleton } from "@/components/common/list-skeleton"
import { PageShell } from "@/components/common/page-shell"
import { SaveShared } from "@/components/offers/save-shared"
import { sharedLink } from "@/lib/share-link"

export const metadata: Metadata = { title: "Guardar oferta · Sooosh", robots: { index: false, follow: false } }

async function Shared({ searchParams }: { searchParams: PageProps<"/guardar">["searchParams"] }) {
  const params = await searchParams
  return <SaveShared link={sharedLink(params)} list={params.lista === "1"} />
}

/** «Compartir → Guardar en Sooosh» (Juan, 21-dic-2026): recibe el enlace que manda el Atajo (la clave y el archivo están en Ajustes). */
export default function GuardarPage(props: PageProps<"/guardar">) {
  return (
    <ProfileGate>
      <PageShell width="narrow" title="Guardar oferta" back={{ href: "/" }} className="gap-6">
        <Suspense fallback={<ListSkeleton />}>
          <Shared searchParams={props.searchParams} />
        </Suspense>
      </PageShell>
    </ProfileGate>
  )
}
