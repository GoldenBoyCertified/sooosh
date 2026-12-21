"use client"

import { useEffect, useState } from "react"
import { RefreshCwIcon } from "lucide-react"
import { Progress } from "@/components/ui/progress"
import { Spinner } from "@/components/ui/spinner"
import { syncClock, untilText } from "@/lib/sync-clock"

/** Estado de la actualización de ofertas en la barra lateral: «Actualizando…» durante la corrida y, si no, cuánto falta para la siguiente (se recalcula cada 30 s). */
export function NextSync() {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    tick()
    const id = setInterval(tick, 30000)
    return () => clearInterval(id)
  }, [])
  if (now === null) return null
  const clock = syncClock(now)
  return (
    <div role="status" className="flex flex-col gap-2 rounded-2xl bg-muted p-3">
      <div className="flex items-center gap-2 text-sm">
        {clock.updating ? <Spinner aria-hidden /> : <RefreshCwIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
        <span className="min-w-0 flex-1 truncate">{clock.updating ? "Actualizando ofertas" : "Próxima actualización"}</span>
      </div>
      {!clock.updating && (
        <>
          <Progress value={clock.progress} aria-label="Avance hacia la próxima actualización" />
          <p className="text-xs text-muted-foreground">{untilText(clock.msLeft)}</p>
        </>
      )}
    </div>
  )
}
