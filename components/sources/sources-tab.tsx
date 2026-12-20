"use client"

import { useEffect, useState } from "react"
import { LoadingState } from "@/components/ai/loading-state"
import { PortalSheet, PortalTile } from "@/components/jobs/sources-status"
import { CompanyDialog, CompanyTile } from "@/components/sources/company-tile"
import { TILE_GRID } from "@/components/tile"
import { Button } from "@/components/ui/button"
import { fold } from "@/lib/keywords/normalize"
import type { CompanyCard } from "@/lib/sources/directory"
import type { SourceStatus } from "@/lib/sources/status"

type Data = { sources: SourceStatus[]; companies: CompanyCard[]; followed: string[]; at: number }
const MESSAGES = ["Revisando el estado de cada fuente…", "Contando las ofertas activas…", "Mirando el historial de lecturas…"]
const PAGE = 40

/** Pestaña «Fuentes»: de dónde salen las ofertas, en una sola cuadrícula (primero portales y plataformas, luego empresas). */
export function SourcesTab({ query }: { query: string }) {
  const [data, setData] = useState<Data | null>(null)
  const [failed, setFailed] = useState(false)
  const [portal, setPortal] = useState<string | null>(null)
  const [company, setCompany] = useState<CompanyCard | null>(null)
  // Cuántas se muestran; vuelve al principio cuando cambia la búsqueda.
  const [more, setMore] = useState({ query: "", n: PAGE })

  useEffect(() => {
    let alive = true
    fetch("/api/sources/directory")
      .then(async (r) => {
        if (!r.ok) throw new Error()
        const d = (await r.json()) as Omit<Data, "at">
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
  const total = portals.length + companies.length
  const shown = more.query === query ? more.n : PAGE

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
      </ul>
      {total > shown && (
        <Button variant="secondary" className="w-fit self-center" onClick={() => setMore({ query, n: shown + PAGE })}>
          Ver más
        </Button>
      )}
      <PortalSheet source={data.sources.find((s) => s.id === portal) ?? null} at={data.at} onClose={() => setPortal(null)} />
      <CompanyDialog
        company={company}
        followed={!!company && data.followed.includes(company.id)}
        onClose={() => setCompany(null)}
        onFollow={(c, follow) => setData({ ...data, followed: follow ? [...data.followed, c.id] : data.followed.filter((id) => id !== c.id) })}
      />
    </div>
  )
}
