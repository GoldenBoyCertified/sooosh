"use client"

import { useEffect, useState } from "react"
import { Spinner } from "@/components/ui/spinner"
import { syncClock, untilText } from "@/lib/sync-clock"
import type { SyncProgress } from "@/lib/sources/progress"

const RADIUS = 6
const LENGTH = 2 * Math.PI * RADIUS

/** Anillo de avance (como el del referente): el arco muestra cuánto del ciclo de 3 h ya pasó. Toma los colores del tema con `currentColor`. */
function Ring({ progress }: { progress: number }) {
  return (
    <svg viewBox="0 0 16 16" className="size-4 shrink-0 -rotate-90" aria-hidden>
      <circle cx="8" cy="8" r={RADIUS} fill="none" strokeWidth="2" stroke="currentColor" className="text-border" />
      <circle cx="8" cy="8" r={RADIUS} fill="none" strokeWidth="2" strokeLinecap="round" stroke="currentColor" className="text-primary" strokeDasharray={LENGTH} strokeDashoffset={LENGTH * (1 - progress / 100)} />
    </svg>
  )
}

/**
 * Estado de la actualización de ofertas, en una sola fila con forma de píldora (referente «Getting started · 1 of 5», Juan, 21-dic-2026).
 * Entre corridas: anillo, «Próxima actualización» y lo que falta. Mientras corre DE VERDAD (lo dice el servidor, `/api/sync-status`): spinner, qué se está haciendo
 * («Leyendo Himalayas») y el porcentaje real. Si el servidor dice que no corre, no se muestra «Actualizando» aunque haya pasado la hora.
 */
export function NextSync() {
  const [now, setNow] = useState<number | null>(null)
  const [lastRun, setRun] = useState<SyncProgress | null>(null)
  const watching = now !== null && syncClock(now).watch
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const id = setInterval(tick, 30000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (!watching) return
    let alive = true
    const ask = () =>
      fetch("/api/sync-status")
        .then((r) => (r.ok ? (r.json() as Promise<SyncProgress>) : null))
        .then((p) => alive && setRun(p?.running ? p : null))
        .catch(() => {})
    void ask()
    const id = setInterval(ask, 15000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [watching])
  if (now === null) return null
  const clock = syncClock(now)
  const run = watching ? lastRun : null
  return (
    <div role="status" className="flex h-9 items-center gap-2 rounded-full bg-muted px-3 text-sm">
      {run ? <Spinner aria-hidden /> : <Ring progress={clock.progress} />}
      <span className="min-w-0 flex-1 truncate">{run ? run.label : "Próxima actualización"}</span>
      <span className="shrink-0 text-xs text-muted-foreground">{run ? `${run.percent} %` : untilText(clock.msLeft).replace("en ", "")}</span>
    </div>
  )
}
