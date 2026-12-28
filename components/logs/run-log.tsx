"use client"

import { stampDayTime, stampTime } from "@/lib/format/stamp"
import { AlertCircleIcon, CheckIcon } from "@/components/icons"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { Badge } from "@/components/ui/badge"
import { durationText, type RunGroup } from "@/lib/sources/run-log"

const when = { format: stampDayTime }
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
          <Badge variant="secondary">
            {!run.ok && <AlertCircleIcon className="text-destructive" aria-hidden />}
            {run.ok ? "Completa" : `${run.failed} con error`}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {durationText(run.ms)} · {n(run.fetched)} leídas · {n(run.created)} nuevas · {n(run.updated)} actualizadas · {n(run.closed)} cerradas · {run.steps.length} {run.steps.length === 1 ? "fuente" : "fuentes"}
        </p>
      </header>
      <Trace>
        {run.steps.map((s) => (
          <TraceCollapsible key={s.id}>
            <TraceCollapsibleTrigger className="pointer-coarse:min-h-11 max-sm:w-full max-sm:items-start">
              {/* En móvil el nombre completo (sin «…») y los datos en su propia línea. */}
              <TraceLine status={s.ok ? undefined : "error"} className="max-sm:min-w-0 max-sm:flex-1 max-sm:flex-wrap">
                <TraceIcon>{s.ok ? <CheckIcon /> : <AlertCircleIcon />}</TraceIcon>
                <TraceTitle className="max-sm:flex-1 max-sm:overflow-visible max-sm:break-words max-sm:whitespace-normal">{s.name}</TraceTitle>
                <TraceDescription className="text-muted-foreground max-sm:basis-full max-sm:pl-6 max-sm:text-xs">
                  {n(s.fetched)} leídas · {durationText(s.ms)}
                </TraceDescription>
              </TraceLine>
            </TraceCollapsibleTrigger>
            <TraceCollapsibleContent>
              <Facts
                rows={[
                  ["Hora", `${when.format(new Date(s.startedAt))} → ${stampTime(new Date(s.finishedAt))}`],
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
