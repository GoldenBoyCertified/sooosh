"use client"

import { RefreshCwIcon, TriangleAlertIcon } from "@/components/icons"
import { useEffect, useState } from "react"
import { LoadingState } from "@/components/ai/loading-state"
import { RunBody, RunLog } from "@/components/logs/run-log"
import { MasterDetail } from "@/components/layout/master-detail"
import { TILE_TRIGGER, Tile } from "@/components/tile"
import { Badge } from "@/components/ui/badge"
import { fold } from "@/lib/keywords/normalize"
import { durationText, RUN_LOG_DAYS, type RunGroup } from "@/lib/sources/run-log"

const day = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
const n = (v: number) => v.toLocaleString("es-CO")

/**
 * Vista «Registros» dentro del buscador (Juan, 21-dic-2026: no sacar a la persona de «Ofertas»). Escritorio: una corrida por tarjeta a la izquierda y su detalle a la derecha;
 * móvil y tableta: todas en una columna. Se puede buscar por nombre de fuente. El registro dura 15 días.
 */
export function RunsTab({ query, desktop }: { query: string; desktop: boolean }) {
  const [runs, setRuns] = useState<RunGroup[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [sel, setSel] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetch("/api/registros")
      .then(async (r) => {
        const d = (await r.json()) as { runs?: RunGroup[] }
        if (!r.ok || !d.runs) throw new Error()
        if (alive) setRuns(d.runs)
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
  }, [])

  if (failed) return <p role="alert" className="px-2 text-sm text-destructive">No se pudo leer el registro. Inténtalo de nuevo.</p>
  if (!runs)
    return (
      <div className="flex justify-center py-16">
        <LoadingState messages={["Leyendo el registro…", "Ordenando las actualizaciones…"]} />
      </div>
    )
  const needle = fold(query.trim())
  const shown = needle ? runs.filter((r) => r.steps.some((s) => fold(s.name).includes(needle))) : runs
  if (!desktop) return shown.length ? <RunLog runs={shown} /> : <p className="py-8 text-center text-sm text-muted-foreground">Nada coincide.</p>

  const current = shown.find((r) => r.startedAt === sel) ?? shown[0]
  return (
    <MasterDetail
      label="Detalle de la actualización"
      list={
        <section className="flex flex-col gap-2" aria-label="Actualizaciones">
          <h2 className="text-sm font-medium">Últimos {RUN_LOG_DAYS} días</h2>
          {shown.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">{needle ? "Nada coincide." : "Aún no hay actualizaciones."}</p>}
          <ul className="flex flex-col gap-2">
            {shown.map((r) => (
              <li key={r.startedAt} className="min-w-0">
                <button type="button" aria-current={current?.startedAt === r.startedAt || undefined} onClick={() => setSel(r.startedAt)} className={TILE_TRIGGER}>
                  <Tile
                    glyph={RefreshCwIcon}
                    eyebrow={r.ok ? "Completa" : "Con errores"}
                    chips={[durationText(r.ms)]}
                    title={day.format(new Date(r.startedAt))}
                    detail={`${r.steps.length} ${r.steps.length === 1 ? "fuente" : "fuentes"}`}
                    meta={`${n(r.fetched)} leídas`}
                    datum={`${n(r.created)} nuevas`}
                    badges={r.failed > 0 ? [{ key: "failed", label: `${r.failed} con error`, detail: "Fuentes que fallaron en esta pasada.", icon: TriangleAlertIcon, tone: "danger", text: String(r.failed) }] : []}
                    active={current?.startedAt === r.startedAt}
                  />
                </button>
              </li>
            ))}
          </ul>
        </section>
      }
      detail={current ? <div className="p-4"><RunBody run={current} /></div> : null}
    />
  )
}
