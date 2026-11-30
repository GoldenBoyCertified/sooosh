"use client"

import { useEffect, useState } from "react"
import { originalAtsStreamClient } from "@/lib/ats/client"
import type { Findings } from "@/lib/ats/findings"
import type { CV } from "@/lib/schemas/cv"

/** Lo que le falta al archivo ORIGINAL para ser compatible con un ATS: se pide una vez por archivo y lo usan «Lo que le falta a tu CV» y, después de generar, el resumen «Lo que cambiamos». */
/** `loading.stage`: el paso real que el servidor está haciendo (`ORIGINAL_STAGES`: 0 = leer el archivo, 1 = comprobar las reglas). */
export type OriginalState = { k: "loading"; stage: number } | { k: "ready"; findings: Findings } | { k: "none" }

export function useOriginalFindings({ cv, file, sourceText }: { cv: CV; file: { id: string; name: string; size: number }; sourceText?: string }): OriginalState {
  const reviewable = file.size > 0 // un CV reabierto del historial no trae archivo
  const [state, setState] = useState<OriginalState>(reviewable ? { k: "loading", stage: 0 } : { k: "none" })
  useEffect(() => {
    if (!reviewable) return
    const ctl = new AbortController()
    originalAtsStreamClient(cv, file.id, file.name, sourceText, (i) => !ctl.signal.aborted && setState({ k: "loading", stage: i }), ctl.signal).then(
      (v) => !ctl.signal.aborted && setState(v?.findings ? { k: "ready", findings: v.findings } : { k: "none" }),
      () => !ctl.signal.aborted && setState({ k: "none" }),
    )
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- una vez por archivo
  }, [file.id])
  return state
}
