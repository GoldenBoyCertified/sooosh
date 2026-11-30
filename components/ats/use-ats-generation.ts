"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ATS_STAGES, generateAtsClient, verifyAtsClient, type AtsBundle } from "@/lib/ats/client"
import type { VerifyView } from "@/lib/ats/verify"
import { setAtsStatus, setProfileExtras } from "@/lib/profile/search-profile"
import type { CV } from "@/lib/schemas/cv"

/**
 * Generación de la versión ATS, con su estado FUERA de la vista para que la pantalla entera reaccione (los pasos arriba del título, el botón que pasa de «Generar» a «Cancelar», el título con
 * la afinidad nueva). Flujo (Juan, 30-nov-2026): generar (avance real por etapas) → verificar SOLA al terminar → «verified» con el porcentaje y el aviso. `ready` solo queda si la verificación falló.
 */
export type AtsPhase =
  | { k: "idle" }
  | { k: "working"; stage: number }
  | { k: "ready"; bundle: AtsBundle }
  | { k: "verifying"; bundle: AtsBundle }
  | { k: "verified"; bundle: AtsBundle; view: VerifyView }
  | { k: "error"; message: string }

/** Etapa que ocupa «Verificando» en la lista de pasos (después de las de generación). */
export const VERIFY_STAGE = ATS_STAGES.length
/** Pasos que se muestran: los de generación (con el del resumen adaptado) y, al final, la verificación. */
export function stageLabels(hasSummary: boolean): string[] {
  return [...ATS_STAGES.map((l, i) => (i === 1 && hasSummary ? "Conservando tu resumen" : l)), "Verificando el formato"]
}
/** ¿Se está generando o verificando? (muestra el avance y el botón «Cancelar»). */
export const isBusy = (p: AtsPhase) => p.k === "working" || p.k === "verifying"

export function useAtsGeneration({ cv, sourceText, savedExtras }: { cv: CV; sourceText: string | undefined; /** lectura profunda ya guardada en el perfil (se hizo al subir el CV) */ savedExtras?: AtsBundle["extras"] }) {
  const [phase, setPhase] = useState<AtsPhase>({ k: "idle" })
  const abort = useRef<AbortController | null>(null)
  // La lectura a fondo es la parte lenta: se hace una vez por CV y «Generar de nuevo» la reutiliza.
  const extras = useRef<AtsBundle["extras"]>(savedExtras ?? null)
  useEffect(() => {
    if (savedExtras && !extras.current) extras.current = savedExtras
  }, [savedExtras])
  useEffect(() => () => abort.current?.abort(), [])

  const verify = useCallback(
    async (bundle: AtsBundle, ctl: AbortController) => {
      setPhase({ k: "verifying", bundle })
      try {
        const view = await verifyAtsClient(cv, sourceText, bundle, ctl.signal)
        if (ctl.signal.aborted) return
        setPhase({ k: "verified", bundle, view })
        setAtsStatus({ at: new Date().toISOString(), validated: view.validated })
      } catch (e) {
        if (ctl.signal.aborted) return
        toast.error((e as Error).message)
        setPhase({ k: "ready", bundle })
      }
    },
    [cv, sourceText],
  )

  const generate = useCallback(async () => {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setPhase({ k: "working", stage: 0 })
    try {
      const bundle = await generateAtsClient(cv, sourceText, (i) => !ctl.signal.aborted && setPhase({ k: "working", stage: i }), ctl.signal, extras.current)
      if (ctl.signal.aborted) return
      extras.current = bundle.extras
      if (bundle.extras) setProfileExtras(bundle.extras)
      setAtsStatus({ at: new Date().toISOString() })
      await verify(bundle, ctl)
    } catch (e) {
      if (!ctl.signal.aborted) setPhase({ k: "error", message: (e as Error).message })
    }
  }, [cv, sourceText, verify])

  /** Reintenta solo la verificación de lo ya generado (si falló). */
  const reverify = useCallback(
    (bundle: AtsBundle) => {
      abort.current?.abort()
      const ctl = new AbortController()
      abort.current = ctl
      void verify(bundle, ctl)
    },
    [verify],
  )

  /** Cancela lo que esté en curso y vuelve al inicio (los datos ya medidos del archivo original siguen ahí). */
  const cancel = useCallback(() => {
    abort.current?.abort()
    setPhase({ k: "idle" })
  }, [])

  return { phase, generate, reverify, cancel, hasSummary: !!cv.summary?.trim() }
}
