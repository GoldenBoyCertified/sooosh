"use client"

import { PageLoader } from "@/components/common/page-loader"
import { useEffect, useState } from "react"
import { JobDetail } from "@/components/jobs/job-detail"
import { SavedOfferView } from "@/components/offers/offer-import"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import type { JobCard } from "@/lib/jobs/search"

export type Selected = { kind: "job" | "saved"; id: string }
type Loaded = { key: string; job?: JobCard; saved?: { result: Parameters<typeof SavedOfferView>[0]["r"]; url: string }; error?: string }

/** El panel derecho de escritorio: el detalle de la oferta elegida, sin salir de la lista. Se pide al abrir cada oferta (la lista solo trae lo de la tarjeta). */
export function DetailPanel({ selected, userCountry, onClose, hideSave = false }: { selected: Selected | null; userCountry?: string; onClose: () => void; hideSave?: boolean }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const key = selected ? `${selected.kind}:${selected.id}` : ""

  useEffect(() => {
    if (!selected) return
    const ctrl = new AbortController()
    const url = selected.kind === "job" ? `/api/oferta/${selected.id}` : `/api/saved?id=${selected.id}`
    fetch(url, { signal: ctrl.signal })
      .then(async (r) => {
        const d = await r.json()
        if (!r.ok) throw new Error(d.error ?? "No se pudo abrir la oferta.")
        setLoaded(selected.kind === "job" ? { key, job: d.job } : { key, saved: { result: d.result, url: d.url } })
      })
      .catch((e: Error) => e.name !== "AbortError" && setLoaded({ key, error: e.message }))
    return () => ctrl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` ya resume `selected`
  }, [key])

  if (!selected)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Elige una oferta</EmptyTitle>
          <EmptyDescription>Aquí verás su detalle completo.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  if (!loaded || loaded.key !== key)
    return (
      <div className="flex h-full">
        <PageLoader label="Abriendo la oferta" messages={["Abriendo la oferta", "Leyendo los requisitos"]} />
      </div>
    )
  if (loaded.error)
    return (
      <div role="alert" className="flex flex-col items-center gap-2 p-4 text-center text-sm text-muted-foreground">
        <p>{loaded.error}</p>
        <Button variant="secondary" onClick={onClose}>
          Volver a la lista
        </Button>
      </div>
    )
  return loaded.job ? <JobDetail key={key} job={loaded.job} userCountry={userCountry} onClose={onClose} hideSave={hideSave} /> : loaded.saved ? <SavedOfferView key={key} r={loaded.saved.result} url={loaded.saved.url} onClose={onClose} userCountry={userCountry} /> : null
}
