"use client"

import { JobCard } from "@/components/jobs/job-card"
import { useOfferDrawer } from "@/components/jobs/use-offer-drawer"
import type { RankedJob } from "@/lib/jobs/rank"

/** Las ofertas de una alerta: cada tarjeta abre su detalle en el drawer, sin salir de la página. */
export function AlertJobs({ jobs, unseen, saved }: { jobs: RankedJob[]; unseen: string[]; saved: string[] }) {
  const { open, drawer } = useOfferDrawer()
  return (
    <>
      <ul className="flex flex-col gap-4">
        {jobs.map((j) => (
          <JobCard key={j.id} job={{ ...j, isNew: unseen.includes(j.id) }} saved={saved.includes(j.id)} onSelect={(id) => open({ kind: "job", id })} />
        ))}
      </ul>
      {drawer}
    </>
  )
}
