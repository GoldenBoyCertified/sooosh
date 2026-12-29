import type { Metadata } from "next"
import { PageLoader } from "@/components/common/page-loader"
import { notFound } from "next/navigation"
import { Suspense } from "react"
import { z } from "zod"
import { AccountProvider } from "@/components/auth/account-context"
import { requireProfile } from "@/lib/auth/session"
import { JobDetail } from "@/components/jobs/job-detail"
import { withDb } from "@/lib/db/resilient"
import { getJobCard } from "@/lib/jobs/search"

export const metadata: Metadata = { title: "Oferta · Sooosh" }

/** Lo que depende de la petición (el id y la base de datos) va dentro de Suspense; el esqueleto sale de inmediato. */
async function Oferta({ params }: { params: Promise<{ id: string }> }) {
  const { profile } = await requireProfile()
  const { id } = await params
  const job = z.string().uuid().safeParse(id).success ? await withDb((db) => getJobCard(db, id)).catch(() => null) : null
  if (!job) notFound()
  return (
    <AccountProvider name={profile.name}>
      <JobDetail job={job} userCountry={profile.country} />
    </AccountProvider>
  )
}

export default function OfertaPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh px-4">
          <PageLoader label="Abriendo la oferta" messages={["Abriendo la oferta", "Leyendo los requisitos", "Preparando cómo postular"]} />
        </div>
      }
    >
      <Oferta params={params} />
    </Suspense>
  )
}
