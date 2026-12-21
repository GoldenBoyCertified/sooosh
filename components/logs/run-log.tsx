"use client"

import { AlertCircleIcon, CheckIcon } from "lucide-react"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { Badge } from "@/components/ui/badge"
import { durationText, type RunGroup } from "@/lib/sources/run-log"

/** Zona fija: el servidor (UTC) y el navegador deben escribir la misma hora o React avisa de un desajuste al hidratar. */
const TZ = "America/Bogota"
const when = new Intl.DateTimeFormat("es-CO", { timeZone: TZ, day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })
const n = (v: number) => v.toLocaleString("es-CO")

/** Datos de un paso, en filas de «nombre · valor» (misma estructura en todos). */
function Facts({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="min-w-0 break-words text-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  )
}

/** El contenido de una corrida: cabecera (cuándo, cuánto tardó, qué trajo) y un paso por fuente con su detalle, con el `Trace` de shadcn (mismo estilo que el análisis del CV). */
export function RunBody({ run }: { run: RunGroup }) {
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="text-base font-medium">{when.format(new Date(run.startedAt))}</h2>
          <Badge variant={run.ok ? "secondary" : "destructive"}>{run.ok ? "Completa" : `${run.failed} con error`}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {durationText(run.ms)} · {n(run.fetched)} leídas · {n(run.created)} nuevas · {n(run.updated)} actualizadas · {n(run.closed)} cerradas · {run.steps.length} {run.steps.length === 1 ? "fuente" : "fuentes"}
        </p>
      </header>
      <Trace>
        {run.steps.map((s) => (
          <TraceCollapsible key={s.id}>
            <TraceCollapsibleTrigger>
              <TraceLine status={s.ok ? undefined : "error"}>
                <TraceIcon>{s.ok ? <CheckIcon /> : <AlertCircleIcon />}</TraceIcon>
                <TraceTitle>{s.name}</TraceTitle>
                <TraceDescription>
                  {n(s.fetched)} leídas · {durationText(s.ms)}
                </TraceDescription>
              </TraceLine>
            </TraceCollapsibleTrigger>
            <TraceCollapsibleContent>
              <Facts
                rows={[
                  ["Hora", `${when.format(new Date(s.startedAt))} → ${new Intl.DateTimeFormat("es-CO", { timeZone: TZ, hour: "numeric", minute: "2-digit", second: "2-digit" }).format(new Date(s.finishedAt))}`],
                  ["Duración", durationText(s.ms)],
                  ["Tiempo por oferta", s.msPerOffer === null ? "—" : durationText(s.msPerOffer)],
                  ["Leídas", n(s.fetched)],
                  ["Nuevas", n(s.created)],
                  ["Actualizadas", n(s.updated)],
                  ["Cerradas", n(s.closed)],
                  ...(s.error ? ([["Error", s.error]] as [string, string][]) : []),
                ]}
              />
            </TraceCollapsibleContent>
          </TraceCollapsible>
        ))}
      </Trace>
    </div>
  )
}

/** Una corrida en una caja `muted` (la página de móvil y tableta). */
function Run({ run }: { run: RunGroup }) {
  return (
    <section className="rounded-2xl bg-muted p-4" aria-label={`Actualización del ${when.format(new Date(run.startedAt))}`}>
      <RunBody run={run} />
    </section>
  )
}

export function RunLog({ runs }: { runs: RunGroup[] }) {
  if (runs.length === 0)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Aún no hay actualizaciones</EmptyTitle>
          <EmptyDescription>Aquí aparecerá cada lectura de las fuentes de ofertas de los últimos 15 días.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  return (
    <div className="flex flex-col gap-6">
      {runs.map((r) => (
        <Run key={r.startedAt} run={r} />
      ))}
    </div>
  )
}
