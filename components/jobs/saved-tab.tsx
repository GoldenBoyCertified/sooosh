"use client"

import { useEffect, useState } from "react"
import { JobCard } from "@/components/jobs/job-card"
import { SavedOfferTile, type SavedOffer } from "@/components/jobs/saved-offer"
import { DetailPanel, type Selected } from "@/components/jobs/detail-panel"
import { MasterDetail } from "@/components/layout/master-detail"
import { CompanyDetail, CompanyDialog, CompanyTile } from "@/components/sources/company-tile"
import { TILE_GRID } from "@/components/tile"
import { fold } from "@/lib/keywords/normalize"
import { useMarks } from "@/lib/profile/job-marks"
import type { RankedJob } from "@/lib/jobs/rank"
import type { CompanyCard } from "@/lib/sources/directory"

/** Pestaña «Guardados»: tus ofertas (las de enlaces primero, la más nueva arriba, y las marcadas en el buscador) y las empresas que sigues. */
export function SavedTab({ query, desktop = false }: { query: string; /** escritorio: lista a la izquierda y detalle a la derecha */ desktop?: boolean }) {
  const marks = useMarks()
  const [companies, setCompanies] = useState<CompanyCard[] | null>(null)
  const [fetched, setFetched] = useState<{ key: string; jobs: RankedJob[] } | null>(null)
  const [open, setOpen] = useState<CompanyCard | null>(null)
  const [error, setError] = useState("")
  const [sel, setSel] = useState<(Selected | { kind: "company"; id: string }) | null>(null)
  const [links, setLinks] = useState<SavedOffer[] | null>(null)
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

  // Escritorio: lo elegido, o —si no existe ya— la primera oferta (o, si no hay, la primera empresa).
  const firstSel: Selected | { kind: "company"; id: string } | null = added?.[0] ? { kind: "saved", id: added[0].id } : jobs?.[0] ? { kind: "job", id: jobs[0].id } : followed?.[0] ? { kind: "company", id: followed[0].id } : null
  const exists = !!sel && (sel.kind === "saved" ? !!added?.some((o) => o.id === sel.id) : sel.kind === "job" ? !!jobs?.some((j) => j.id === sel.id) : !!followed?.some((c) => c.id === sel.id))
  const current = exists ? sel : firstSel
  const onFollow = (c: CompanyCard, follow: boolean) => setCompanies((list) => (follow ? [...(list ?? []), c] : (list?.filter((x) => x.id !== c.id) ?? null)))
  const list = (
    <div className="flex flex-col gap-6">
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {empty && <p className="py-8 text-center text-sm text-muted-foreground">{needle ? "Nada coincide." : "Guarda una oferta o usa «Agregar» para seguir una empresa."}</p>}
      {offers > 0 && (
        <section className="flex flex-col gap-2" aria-label="Ofertas guardadas">
          <h2 className="text-sm font-medium">Ofertas</h2>
          <ul className={desktop ? "flex flex-col gap-2" : TILE_GRID}>
            {added?.map((o) => (
              <li key={o.id} className="min-w-0">
                <SavedOfferTile o={o} onSelect={desktop ? (id) => setSel({ kind: "saved", id }) : undefined} active={desktop && current?.kind === "saved" && current.id === o.id} />
              </li>
            ))}
            {jobs?.map((j) => (
              <JobCard key={j.id} job={j} saved onSelect={desktop ? (id) => setSel({ kind: "job", id }) : undefined} active={desktop && current?.kind === "job" && current.id === j.id} />
            ))}
          </ul>
        </section>
      )}
      {!!followed?.length && (
        <section className="flex flex-col gap-2" aria-label="Empresas que sigues">
          <h2 className="text-sm font-medium">Empresas que sigues</h2>
          <ul className={desktop ? "flex flex-col gap-2" : TILE_GRID}>
            {followed.map((c) => (
              <li key={c.id} className="min-w-0">
                <CompanyTile c={c} mine active={desktop && current?.kind === "company" && current.id === c.id} onOpen={() => (desktop ? setSel({ kind: "company", id: c.id }) : setOpen(c))} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
  if (desktop) {
    const company = current?.kind === "company" ? followed?.find((c) => c.id === current.id) : undefined
    return (
      <MasterDetail
        label="Detalle de lo guardado"
        list={list}
        detail={company ? <CompanyDetail company={company} followed onFollow={onFollow} /> : <DetailPanel selected={current && current.kind !== "company" ? current : null} onClose={() => setSel(null)} />}
      />
    )
  }
  return (
    <>
      {list}
      <CompanyDialog company={open} followed={!!open && !!companies?.some((c) => c.id === open.id)} onClose={() => setOpen(null)} onFollow={onFollow} />
    </>
  )
}
