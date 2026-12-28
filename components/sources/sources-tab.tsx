"use client"

import { sharedGet } from "@/lib/client/shared-get"
import { useEffect, useState } from "react"
import { LoadingState } from "@/components/ai/loading-state"
import { PortalDetail, PortalSheet, PortalTile } from "@/components/jobs/sources-status"
import { MasterDetail } from "@/components/layout/master-detail"
import { CompanyDetail, CompanyDialog, CompanyTile } from "@/components/sources/company-tile"
import { TILE_GRID } from "@/components/tile"
import { Button } from "@/components/ui/button"
import { COUNTRIES } from "@/lib/jobs/geo"
import { fold } from "@/lib/keywords/normalize"
import { DirectoryTile } from "@/components/sources/directory-tile"
import type { CompanyCard } from "@/lib/sources/directory"
import type { DirectoryEntry } from "@/lib/sources/directory-shared"
import type { SourceStatus } from "@/lib/sources/status"

type Data = { sources: SourceStatus[]; companies: CompanyCard[]; directory?: DirectoryEntry[]; followed: string[]; bells?: string[]; at: number }
const MESSAGES = ["Revisando el estado de cada fuente…", "Contando las ofertas activas…", "Mirando el historial de lecturas…"]
const PAGE = 40

/** Pestaña «Fuentes»: de dónde salen las ofertas. Móvil y tableta: una cuadrícula (portales y luego empresas). Escritorio: dos grupos, «Portales» y «Empresas», y la ficha al lado. */
export function SourcesTab({ query, desktop = false }: { query: string; desktop?: boolean }) {
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState(false)
  const [portal, setPortal] = useState<string | null>(null)
  const [company, setCompany] = useState<CompanyCard | null>(null)
  const [sel, setSel] = useState<{ kind: "portal" | "company"; id: string } | null>(null)
  // Cuántas se muestran; vuelve al principio cuando cambia la búsqueda.
  const [more, setMore] = useState({ query: "", n: PAGE })

  useEffect(() => {
    let alive = true
    sharedGet<Omit<Data, "at">>("/api/sources/directory", { ttlMs: 10_000 })
      .then(({ ok, data: d }) => {
        if (!ok || !d) throw new Error()
        if (alive) setData({ ...d, at: Date.now() })
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [])

  if (failed) return <p role="alert" className="text-sm text-destructive">No se pudieron cargar las fuentes. Inténtalo de nuevo.</p>
  if (!data) return <div className="flex justify-center py-16"><LoadingState messages={MESSAGES} /></div>

  const needle = fold(query.trim())
  const match = (...parts: string[]) => fold(parts.join(" ")).includes(needle)
  const portals = data.sources.filter((s) => match(s.name, s.kind, ...s.stats.countries.map((c) => c.name)))
  const companies = data.companies.filter((c) => match(c.name, c.platform, ...c.countries.map((x) => x.name)))
  const directory = (data.directory ?? []).filter((e) => match(e.name, COUNTRIES.find((c) => c.code === e.country)?.name ?? ""))
  const total = portals.length + companies.length + directory.length
  const shown = more.query === query ? more.n : PAGE

  const onFollow = (c: CompanyCard, follow: boolean) => setData({ ...data, followed: follow ? [...data.followed, c.id] : data.followed.filter((id) => id !== c.id) })
  const bells = data.bells ?? []
  const onBell = (id: string, on: boolean) => setData({ ...data, bells: on ? [...bells, id] : bells.filter((x) => x !== id) })
  const shownCompanies = companies.slice(0, Math.max(desktop ? shown : 0, shown - portals.length))
  const more_ = total > shown && (
    <Button variant="secondary" className="w-fit self-center" onClick={() => setMore({ query, n: shown + PAGE })}>
      Ver más
    </Button>
  )

  if (desktop) {
    // Lo elegido, o —si ya no está— el primer portal (o la primera empresa).
    const first = portals[0] ? { kind: "portal" as const, id: portals[0].id } : companies[0] ? { kind: "company" as const, id: companies[0].id } : null
    const ok = !!sel && (sel.kind === "portal" ? portals.some((p) => p.id === sel.id) : companies.some((c) => c.id === sel.id))
    const current = ok ? sel : first
    const cPortal = current?.kind === "portal" ? portals.find((p) => p.id === current.id) : undefined
    const cCompany = current?.kind === "company" ? companies.find((c) => c.id === current.id) : undefined
    return (
      <MasterDetail
        label="Detalle de la fuente"
        list={
          <>
            {total === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Ninguna fuente coincide.</p>}
            {portals.length > 0 && (
              <section className="flex flex-col gap-2" aria-label="Portales">
                <h2 className="text-sm font-medium">Portales</h2>
                <ul className="flex flex-col gap-2">
                  {portals.map((p) => (
                    <li key={p.id} className="min-w-0">
                      <PortalTile s={p} active={current?.kind === "portal" && current.id === p.id} onOpen={() => setSel({ kind: "portal", id: p.id })} />
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {companies.length > 0 && (
              <section className="flex flex-col gap-2" aria-label="Empresas">
                <h2 className="text-sm font-medium">Empresas</h2>
                <ul className="flex flex-col gap-2">
                  {shownCompanies.map((c) => (
                    <li key={c.id} className="min-w-0">
                      <CompanyTile c={c} mine={data.followed.includes(c.id)} active={current?.kind === "company" && current.id === c.id} onOpen={() => setSel({ kind: "company", id: c.id })} />
                    </li>
                  ))}
                </ul>
                {companies.length > shownCompanies.length && (
                  <Button variant="secondary" className="w-fit self-center" onClick={() => setMore({ query, n: shown + PAGE })}>
                    Ver más
                  </Button>
                )}
              </section>
            )}
            {directory.length > 0 && (
              <section className="flex flex-col gap-2" aria-label="Directorio de empresas">
                <h2 className="text-sm font-medium">Directorio de empresas</h2>
                <ul className="flex flex-col gap-2">
                  {directory.slice(0, shown).map((e) => (
                    <li key={e.id} className="min-w-0">
                      <DirectoryTile e={e} bell={bells.includes(e.id)} onBell={onBell} />
                    </li>
                  ))}
                </ul>
                {directory.length > shown && (
                  <Button variant="secondary" className="w-fit self-center" onClick={() => setMore({ query, n: shown + PAGE })}>
                    Ver más
                  </Button>
                )}
              </section>
            )}
          </>
        }
        detail={cPortal ? <PortalDetail key={cPortal.id} s={cPortal} at={data.at} /> : cCompany ? <CompanyDetail key={cCompany.id} company={cCompany} followed={data.followed.includes(cCompany.id)} onFollow={onFollow} /> : null}
      />
    )
  }

  return (
    <div className="flex flex-col gap-2">
      {total === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Ninguna fuente coincide.</p>}
      <ul className={TILE_GRID}>
        {portals.slice(0, shown).map((s) => (
          <li key={s.id} className="min-w-0">
            <PortalTile s={s} onOpen={() => setPortal(s.id)} />
          </li>
        ))}
        {companies.slice(0, Math.max(0, shown - portals.length)).map((c) => (
          <li key={c.id} className="min-w-0">
            <CompanyTile c={c} mine={data.followed.includes(c.id)} onOpen={() => setCompany(c)} />
          </li>
        ))}
        {directory.slice(0, Math.max(0, shown - portals.length - companies.length)).map((e) => (
          <li key={e.id} className="min-w-0">
            <DirectoryTile e={e} bell={bells.includes(e.id)} onBell={onBell} />
          </li>
        ))}
      </ul>
      {more_}
      <PortalSheet source={data.sources.find((s) => s.id === portal) ?? null} at={data.at} onClose={() => setPortal(null)} />
      <CompanyDialog company={company} followed={!!company && data.followed.includes(company.id)} onClose={() => setCompany(null)} onFollow={onFollow} />
    </div>
  )
}
