"use client"

import { useEffect, useState } from "react"
import { JobCard } from "@/components/jobs/job-card"
import { SavedOfferDialog, SavedOfferTile, type SavedOffer } from "@/components/jobs/saved-offer"
import { CompanyDialog, CompanyTile } from "@/components/sources/company-tile"
import { TILE_GRID } from "@/components/tile"
import { fold } from "@/lib/keywords/normalize"
import { useMarks } from "@/lib/profile/job-marks"
import type { RankedJob } from "@/lib/jobs/rank"
import type { CompanyCard } from "@/lib/sources/directory"

/** Pestaña «Guardados»: tus ofertas (las de enlaces primero, la más nueva arriba, y las marcadas en el buscador) y las empresas que sigues. */
export function SavedTab({ query }: { query: string }) {
  const marks = useMarks()
  const [companies, setCompanies] = useState<CompanyCard[] | null>(null)
  const [fetched, setFetched] = useState<{ key: string; jobs: RankedJob[] } | null>(null)
  const [open, setOpen] = useState<CompanyCard | null>(null)
  const [error, setError] = useState("")
  const [links, setLinks] = useState<SavedOffer[] | null>(null)
  const [link, setLink] = useState<SavedOffer | null>(null)
  const savedKey = marks.saved.slice(-100).join(",")

  useEffect(() => {
    let alive = true
    fetch("/api/companies")
      .then(async (r) => {
        const d = (await r.json()) as { companies?: CompanyCard[] }
        if (!r.ok || !d.companies) throw new Error()
        if (alive) setCompanies(d.companies)
      })
      .catch(() => alive && setError("No se pudieron leer tus empresas."))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    fetch("/api/saved")
      .then(async (r) => {
        const d = (await r.json()) as { offers?: SavedOffer[] }
        if (!r.ok || !d.offers) throw new Error()
        if (alive) setLinks(d.offers)
      })
      .catch(() => alive && setError("No se pudieron leer tus ofertas guardadas."))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    if (!savedKey) return
    let alive = true
    fetch("/api/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ region: "LATAM", savedIds: savedKey.split(",") }) })
      .then(async (r) => {
        const d = (await r.json()) as { jobs?: RankedJob[] }
        if (!r.ok || !d.jobs) throw new Error()
        if (alive) setFetched({ key: savedKey, jobs: d.jobs })
      })
      .catch(() => alive && setError("No se pudieron leer tus ofertas guardadas."))
    return () => {
      alive = false
    }
  }, [savedKey])

  const needle = fold(query.trim())
  const all = !savedKey ? [] : fetched?.key === savedKey ? fetched.jobs : null
  const jobs = all?.filter((j) => fold(`${j.title} ${j.company ?? ""} ${j.locationText ?? ""}`).includes(needle)) ?? null
  const followed = companies?.filter((c) => fold(`${c.name} ${c.countries.map((x) => x.name).join(" ")}`).includes(needle)) ?? null
  const added = links?.filter((o) => fold(`${o.title} ${o.company ?? ""}`).includes(needle)) ?? null
  const offers = (jobs?.length ?? 0) + (added?.length ?? 0)
  const empty = jobs?.length === 0 && added?.length === 0 && followed?.length === 0

  return (
    <div className="flex flex-col gap-6">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {empty && <p className="py-8 text-center text-sm text-muted-foreground">{needle ? "Nada coincide." : "Guarda una oferta o usa «Agregar» para seguir una empresa."}</p>}
      {offers > 0 && (
        <section className="flex flex-col gap-2" aria-label="Ofertas guardadas">
          <h2 className="text-sm font-medium">Ofertas</h2>
          <ul className={TILE_GRID}>
            {added?.map((o) => (
              <li key={o.id} className="min-w-0">
                <SavedOfferTile o={o} onOpen={() => setLink(o)} />
              </li>
            ))}
            {jobs?.map((j) => (
              <JobCard key={j.id} job={j} saved />
            ))}
          </ul>
        </section>
      )}
      {!!followed?.length && (
        <section className="flex flex-col gap-2" aria-label="Empresas que sigues">
          <h2 className="text-sm font-medium">Empresas que sigues</h2>
          <ul className={TILE_GRID}>
            {followed.map((c) => (
              <li key={c.id} className="min-w-0">
                <CompanyTile c={c} mine onOpen={() => setOpen(c)} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <SavedOfferDialog offer={link} onClose={() => setLink(null)} onRemoved={(id) => setLinks((list) => list?.filter((x) => x.id !== id) ?? null)} />
      <CompanyDialog
        company={open}
        followed={!!open && !!companies?.some((c) => c.id === open.id)}
        onClose={() => setOpen(null)}
        onFollow={(c, follow) => setCompanies((list) => (follow ? [...(list ?? []), c] : (list?.filter((x) => x.id !== c.id) ?? null)))}
      />
    </div>
  )
}
