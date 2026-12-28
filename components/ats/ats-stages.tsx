"use client"

import { useEffect, useState } from "react"
import { CheckIcon, CircleIcon } from "@/components/icons"
import { Spinner } from "@/components/ui/spinner"
import { Trace, TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace"
import { nextProgress } from "@/lib/cv/progress"
import { isBusy, stageLabels, VERIFY_STAGE, type AtsPhase } from "@/components/ats/use-ats-generation"

/**
 * Porcentaje de CADA paso de la generación: el hecho marca 100 %, el pendiente 0 % y el actual avanza suave hacia 98 % sin alcanzarlo hasta
 * que el servidor avisa que terminó (`lib/cv/progress.ts`). El primer paso (leer a fondo el CV) es el lento y no avisa cuánto lleva: tardó
 * 160–220 s en las mediciones de A5 (`docs/BENCHMARKS.md`), así que su avance es muy gradual; es una aproximación, no una medición.
 */
export function StepPercent({ state, slow }: { state: "done" | "running" | "pending"; slow: boolean }) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (state !== "running") return
    const rate = slow ? 0.004 : 0.03
    const t = setInterval(() => setValue((v) => nextProgress(v, 0, rate, 1)), 150)
    return () => clearInterval(t)
  }, [state, slow])
  const shown = state === "done" ? 100 : state === "pending" ? 0 : Math.floor(value)
  return (
    <span role="progressbar" aria-label="Avance del paso" aria-valuemin={0} aria-valuemax={100} aria-valuenow={shown}>
      {shown} %
    </span>
  )
}

/**
 * Lista de pasos con su porcentaje (Trace de shadcn): hechos con ✓, el actual con brillo y spinner, los siguientes atenuados. Es la MISMA para generar la versión ATS y para revisar el archivo original (Juan,
 * 30-nov-2026): `current` es el paso real que informa el servidor; `skipped(i)` marca un paso que no hace falta y se da por hecho (p. ej. «Conservando tu resumen»); `slow(i)` lo pinta con avance muy gradual.
 */
export function StagesTrace({ labels, current, skipped, slow }: { labels: readonly string[]; current: number; skipped?: (i: number) => boolean; slow?: (i: number) => boolean }) {
  return (
    <Trace role="status" aria-live="polite">
      {labels.map((label, i) => {
        const skip = !!skipped?.(i)
        const done = i < current || (skip && current >= i)
        const running = i === current && !skip
        return (
          <TraceLine key={label} status={running ? "running" : done ? undefined : "pending"} aria-current={running ? "step" : undefined}>
            <TraceIcon>{done ? <CheckIcon /> : running ? <Spinner /> : <CircleIcon />}</TraceIcon>
            <TraceTitle>{label}</TraceTitle>
            <TraceDescription>
              <StepPercent state={done ? "done" : running ? "running" : "pending"} slow={!!slow?.(i)} />
            </TraceDescription>
          </TraceLine>
        )
      })}
    </Trace>
  )
}

/** Los pasos de generar la versión ATS (y verificarla): van DEBAJO de la tarjeta del CV mientras se genera. El primero (leer a fondo el CV) es el lento. */
export function AtsStages({ phase, hasSummary }: { phase: AtsPhase; hasSummary: boolean }) {
  if (!isBusy(phase)) return null
  return <StagesTrace labels={stageLabels(hasSummary)} current={phase.k === "working" ? phase.stage : VERIFY_STAGE} skipped={(i) => i === 1 && hasSummary} slow={(i) => i === 0} />
}
