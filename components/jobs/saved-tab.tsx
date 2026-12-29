"use client"

import { onPullRefresh } from "@/lib/client/pull-refresh"
import { sharedGet } from "@/lib/client/shared-get"
import { useEffect, useState } from "react"
import { JobCard } from "@/components/jobs/job-card"
import { SavedOfferTile, type SavedOffer } from "@/components/jobs/saved-offer"
import { DetailPanel, type Selected } from "@/components/jobs/detail-panel"
import { OfferDrawer } from "@/components/jobs/offer-drawer"
import { MasterDetail } from "@/components/layout/master-detail"
import { CompanyDetail, CompanyDialog, CompanyTile } from "@/components/sources/company-tile"
import { TILE_GRID } from "@/components/tile"
import { MoveMenu, NoteButton, SectionHeader } from "@/components/tracking/tracked-offers"
import { removeOffer } from "@/app/mis-ofertas/actions"
import { Button } from "@/components/ui/button"
import { BookmarkIcon, Trash2Icon } from "@/components/icons"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { toast } from "sonner"
import type { Collection } from "@/lib/tracking/collections-shared"
import { fold } from "@/lib/keywords/normalize"
import { WeekCard } from "@/components/jobs/week-card"
import { useMarks } from "@/lib/profile/job-marks"
import type { RankedJob } from "@/lib/jobs/rank"
import type { CompanyCard } from "@/lib/sources/directory"

/** Pestaña «Guardados»: tus ofertas (las de enlaces primero, la más nueva arriba, y las marcadas en el buscador) y las empresas que sigues. */
export function SavedTab({ query, desktop = false, category = null, categories = [], onCategoriesChanged }: { query: string; /** escritorio: lista a la izquierda y detalle a la derecha */ desktop?: boolean; /** la categoría elegida en la barra lateral: muestra solo sus ofertas (de cualquier origen) */ category?: string | null; categories?: Collection[]; onCategoriesChanged?: () => void }) {
  const marks = useMarks()
  const [companies, setCompanies] = useState<CompanyCard[] | null>(null)
  const [fetched, setFetched] = useState<{ key: string; jobs: RankedJob[] } | null>(null)
  const [open, setOpen] = useState<CompanyCard | null>(null)
  const [error, setError] = useState("")
  const [sel, setSel] = useState<(Selected | { kind: "company"; id: string }) | null>(null)
  const [links, setLinks] = useState<SavedOffer[] | null>(null)
  const [reload, setReload] = useState(0)
  const savedKey = marks.saved.slice(-100).join(",")
  useEffect(() => onPullRefresh(() => (setReload((n) => n + 1), new Promise((r) => setTimeout(r, 900)))), [])

  useEffect(() => {
    let alive = true
    sharedGet<{ companies?: CompanyCard[] }>("/api/companies")
      .then(({ ok, data: d }) => {
        if (!ok || !d?.companies) throw new Error()
        if (alive) setCompanies(d.companies)
      })
      .catch(() => alive && setError("No se pudieron leer tus empresas."))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    let alive = true
    sharedGet<{ offers?: SavedOffer[] }>("/api/saved", { fresh: reload > 0 })
      .then(({ ok, data: d }) => {
        if (!ok || !d?.offers) throw new Error()
        if (alive) setLinks(d.offers)
      })
      .catch(() => alive && setError("No se pudieron leer tus ofertas guardadas."))
    return () => {
      alive = false
    }
  }, [reload])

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
  const jobs = category ? [] : all?.filter((j) => fold(`${j.title} ${j.company ?? ""} ${j.locationText ?? ""}`).includes(needle)) ?? null
  const followed = category ? [] : companies?.filter((c) => fold(`${c.name} ${c.countries.map((x) => x.name).join(" ")}`).includes(needle)) ?? null
  // Sin categoría elegida: las de enlace y texto (las del buscador salen como tarjetas de oferta). Con categoría: todas las de ella.
  const added = links?.filter((o) => (category ? o.collectionId === category : o.origin !== "buscador") && fold(`${o.title} ${o.company ?? ""}`).includes(needle)) ?? null
  // Orden de «Guardados»: lo último que guardaste, primero (la fecha de publicación no manda: se guarda a mano y a veces una oferta ya tiene semanas). Las del buscador sin fecha de
  // guardado (anteriores a este dato) van después, de la más nueva a la más vieja según su posición.
  const ordered = [
    ...(added ?? []).map((o) => ({ kind: "saved" as const, o, t: Date.parse(o.savedAt) || 0, pos: 0 })),
    ...(jobs ?? []).map((j) => ({ kind: "job" as const, j, t: marks.at[j.id] ?? 0, pos: marks.saved.indexOf(j.id) })),
  ].sort((a, b) => b.t - a.t || b.pos - a.pos)
  const chosen = category ? (categories.find((c) => c.id === category) ?? null) : null
  const offers = (jobs?.length ?? 0) + (added?.length ?? 0)
  const empty = jobs?.length === 0 && added?.length === 0 && followed?.length === 0

  // Escritorio: lo elegido, o —si no existe ya— la primera oferta (o, si no hay, la primera empresa).
  const firstSel: Selected | { kind: "company"; id: string } | null = added?.[0] ? { kind: "saved", id: added[0].id } : jobs?.[0] ? { kind: "job", id: jobs[0].id } : followed?.[0] ? { kind: "company", id: followed[0].id } : null
  const exists = !!sel && (sel.kind === "saved" ? !!added?.some((o) => o.id === sel.id) : sel.kind === "job" ? !!jobs?.some((j) => j.id === sel.id) : !!followed?.some((c) => c.id === sel.id))
  const current = exists ? sel : firstSel
  const onFollow = (c: CompanyCard, follow: boolean) => setCompanies((list) => (follow ? [...(list ?? []), c] : (list?.filter((x) => x.id !== c.id) ?? null)))
  const list = (
    <div className="flex flex-col gap-6">
      {!category && !needle && links && <WeekCard offers={links.filter((o) => o.origin !== "alerta")} onSelect={(id) => setSel({ kind: "saved", id })} />}
      {chosen && <SectionHeader collection={chosen} count={added?.length ?? 0} onChanged={onCategoriesChanged} />}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {empty && (needle || category ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{needle ? "Nada coincide." : "Aún no hay ofertas aquí. Muévelas con «Mover» desde su detalle."}</p>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookmarkIcon aria-hidden />
            </EmptyMedia>
            <EmptyTitle>Aún no guardas nada</EmptyTitle>
            <EmptyDescription>Marca una oferta con el marcador o pega un enlace desde «Agregar enlace» en el menú.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ))}
      {offers > 0 && (
        <section className="flex flex-col gap-2" aria-label="Ofertas guardadas">
          <h2 className="text-sm font-medium">Ofertas</h2>
          <ul className={desktop ? "flex flex-col gap-2" : TILE_GRID}>
            {ordered.map((it) =>
              it.kind === "saved" ? (
                <li key={`s-${it.o.id}`} className="min-w-0">
                  <SavedOfferTile o={it.o} onSelect={(id) => setSel({ kind: "saved", id })} active={desktop && current?.kind === "saved" && current.id === it.o.id} />
                </li>
              ) : (
                <JobCard key={`j-${it.j.id}`} job={it.j} saved savedAt={it.t ? new Date(it.t).toISOString() : null} onSelect={(id) => setSel({ kind: "job", id })} active={desktop && current?.kind === "job" && current.id === it.j.id} />
              ),
            )}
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
    const tracked = current?.kind === "saved" ? links?.find((o) => o.id === current.id) : undefined
    const company = current?.kind === "company" ? followed?.find((c) => c.id === current.id) : undefined
    return (
      <MasterDetail
        label="Detalle de lo guardado"
        list={list}
        detail={
          company ? (
            <CompanyDetail company={company} followed onFollow={onFollow} />
          ) : (
            <div className="flex flex-col gap-2">
              {tracked && (
                <div className="flex flex-wrap items-center gap-2 px-4 pt-3" role="toolbar" aria-label="Organizar esta oferta">
                  <MoveMenu offer={tracked} collections={categories} onMoved={() => (setReload((n) => n + 1), onCategoriesChanged?.())} />
                  <NoteButton offer={tracked} onSaved={() => setReload((n) => n + 1)} />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground"
                    onClick={async () => {
                      if (await removeOffer(tracked.id)) (setReload((n) => n + 1), setSel(null))
                      else toast.error("No pudimos quitar la oferta. Inténtalo de nuevo.")
                    }}
                  >
                    <Trash2Icon aria-hidden />
                    Quitar
                  </Button>
                  {tracked.note && <p className="w-full text-xs text-muted-foreground">Nota: {tracked.note}</p>}
                </div>
              )}
              <DetailPanel selected={current && current.kind !== "company" ? current : null} onClose={() => setSel(null)} />
            </div>
          )
        }
      />
    )
  }
  return (
    <>
      {list}
      <OfferDrawer hideSave selected={sel && sel.kind !== "company" ? sel : null} onClose={() => setSel(null)} />
      <CompanyDialog company={open} followed={!!open && !!companies?.some((c) => c.id === open.id)} onClose={() => setOpen(null)} onFollow={onFollow} />
    </>
  )
}
