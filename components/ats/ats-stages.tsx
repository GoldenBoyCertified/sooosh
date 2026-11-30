"use client"

import { useEffect, useState } from "react"
import { CheckIcon, CircleIcon } from "lucide-react"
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

/** Los pasos reales del proceso (Trace de shadcn): hechos con ✓, el actual con brillo y spinner, los siguientes atenuados. Va ARRIBA del título mientras se genera y se verifica. */
export function AtsStages({ phase, hasSummary }: { phase: AtsPhase; hasSummary: boolean }) {
  if (!isBusy(phase)) return null
  const current = phase.k === "working" ? phase.stage : VERIFY_STAGE
  return (
    <Trace role="status" aria-live="polite">
      {stageLabels(hasSummary).map((label, i) => {
        const done = i < current || (i === 1 && hasSummary && current >= 1)
        const running = i === current && !(i === 1 && hasSummary)
        return (
          <TraceLine key={label} status={running ? "running" : done ? undefined : "pending"} aria-current={running ? "step" : undefined}>
            <TraceIcon>{done ? <CheckIcon /> : running ? <Spinner /> : <CircleIcon />}</TraceIcon>
            <TraceTitle>{label}</TraceTitle>
            <TraceDescription>
              <StepPercent state={done ? "done" : running ? "running" : "pending"} slow={i === 0} />
            </TraceDescription>
          </TraceLine>
        )
      })}
    </Trace>
  )
}
