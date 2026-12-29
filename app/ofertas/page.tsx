import type { Metadata } from "next"
import { Suspense } from "react"
import { ProfileGate } from "@/components/auth/profile-gate"
import { JobSearch } from "@/components/jobs/job-search"
import { SettingsContent } from "@/components/settings/settings-content"

export const metadata: Metadata = { title: "Buscar ofertas · Sooosh", description: "Encuentra posiciones abiertas por región y mira cuánto encaja tu CV." }

/** Ajustes dentro de «Ofertas» (móvil): solo se arma en el servidor cuando la dirección pide `?tab=ajustes`; el resto del tiempo no cuesta ni una consulta. */
async function SettingsSlot({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  return (await searchParams).tab === "ajustes" ? <SettingsContent /> : null
}

export default function OfertasPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  return (
    <ProfileGate>
      <JobSearch
        settings={
          <Suspense fallback={null}>
            <SettingsSlot searchParams={searchParams} />
          </Suspense>
        }
      />
    </ProfileGate>
  )
}
