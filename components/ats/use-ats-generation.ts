"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "sonner"
import { ATS_STAGES, DOCX, PDF, generateAtsClient, savedAtsClient, toBlob, verifyAtsClient, type AtsBundle } from "@/lib/ats/client"
import { getDesign } from "@/lib/ats/design-store"
import { cvStamp, designStamp, type LocalAtsVersion } from "@/lib/ats/local-version"
import type { SavedAtsInfo } from "@/lib/ats/saved"
import type { VerifyView } from "@/lib/ats/verify"
import { setAtsStatus, setAtsVersion, setProfileExtras } from "@/lib/profile/search-profile"
import type { CV } from "@/lib/schemas/cv"

/**
 * Generación de la versión ATS, con su estado FUERA de la vista para que la pantalla entera reaccione (los pasos arriba del título, el botón que pasa de «Generar» a «Cancelar», el título con
 * la afinidad nueva). Flujo (Juan, 30-nov-2026): generar (avance real por etapas) → verificar SOLA al terminar → «verified» con el porcentaje y el aviso. `ready` solo queda si la verificación falló.
 * La versión verificada se guarda en la cuenta (el servidor, al verificar): al volver a entrar, `restoring` pregunta por ella y, si sigue siendo la del CV actual, la pantalla arranca en `saved` en vez de pedir
 * que se genere de nuevo. Cambiar el CV (volver a validarlo) la deja desactualizada y se arranca en `idle`.
 */
export type AtsPhase =
  | { k: "restoring" }
  | { k: "saved"; info: SavedAtsInfo }
  | { k: "idle" }
  | { k: "working"; stage: number }
  | { k: "ready"; bundle: AtsBundle }
  | { k: "verifying"; bundle: AtsBundle }
  | { k: "verified"; bundle: AtsBundle; view: VerifyView }
  | { k: "error"; message: string }

/** Una versión guardada en el navegador, como si acabara de generarse: los archivos (con su `Blob`) y el resultado ya verificado. */
function fromLocal(v: LocalAtsVersion): { bundle: AtsBundle; view: LocalAtsVersion["view"] } {
  const bundle: AtsBundle = {
    pdf: { blob: toBlob(v.pdf.base64, PDF), name: v.pdf.name, base64: v.pdf.base64 },
    docx: { blob: toBlob(v.docx.base64, DOCX), name: v.docx.name, base64: v.docx.base64 },
    pages: v.pages,
    extras: null,
    summary: null,
    summaryFromCv: true,
    summaryReason: null,
    warnings: [],
  }
  return { bundle, view: v.view }
}

/** Etapa que ocupa «Verificando» en la lista de pasos (después de las de generación). */
export const VERIFY_STAGE = ATS_STAGES.length
/** Pasos que se muestran: los de generación (con el del resumen adaptado) y, al final, la verificación. */
export function stageLabels(hasSummary: boolean): string[] {
  return [...ATS_STAGES.map((l, i) => (i === 1 && hasSummary ? "Conservando tu resumen" : l)), "Verificando el formato"]
}
/** ¿Se está generando o verificando? (muestra el avance y el botón «Cancelar»). */
export const isBusy = (p: AtsPhase) => p.k === "working" || p.k === "verifying"

export function useAtsGeneration({ cv, sourceText, savedExtras, cvValidatedAt, localVersion }: { cv: CV; /** la última versión generada con ESTE CV, guardada en este navegador: la pantalla arranca mostrándola */ localVersion?: LocalAtsVersion; sourceText: string | undefined; /** lectura profunda ya guardada en el perfil (se hizo al subir el CV) */ savedExtras?: AtsBundle["extras"]; /** cuándo se validó este CV: la versión guardada solo vale si salió de esa validación */ cvValidatedAt?: string }) {
  const [phase, setPhase] = useState<AtsPhase>(() => {
    if (localVersion) return { k: "verified", ...fromLocal(localVersion) }
    return cvValidatedAt ? { k: "restoring" } : { k: "idle" }
  })
  const abort = useRef<AbortController | null>(null)
  // Lo último que se estaba mostrando (versión guardada o recién generada): si se cancela una versión NUEVA, se vuelve a eso en vez de a la pantalla en blanco.
  const phaseRef = useRef(phase)
  useEffect(() => {
    phaseRef.current = phase
  })
  const previous = useRef<AtsPhase | null>(null)
  // La lectura a fondo es la parte lenta: se hace una vez por CV y «Generar de nuevo» la reutiliza.
  const extras = useRef<AtsBundle["extras"]>(savedExtras ?? null)
  useEffect(() => {
    if (savedExtras && !extras.current) extras.current = savedExtras
  }, [savedExtras])
  useEffect(() => () => abort.current?.abort(), [])

  // Al entrar: ¿hay una versión guardada de ESTE CV? Si la persona ya empezó a generar mientras tanto, no se pisa.
  useEffect(() => {
    if (!cvValidatedAt || localVersion) return // lo guardado en este navegador manda (es inmediato y no necesita al servidor)
    const ctl = new AbortController()
    void savedAtsClient(ctl.signal).then((info) => {
      if (ctl.signal.aborted) return
      setPhase((p) => (p.k === "restoring" ? (info && info.cvValidatedAt === cvValidatedAt ? { k: "saved", info } : { k: "idle" }) : p))
    })
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al entrar: `localVersion` cambia al guardar una versión nueva y no debe volver a preguntar
  }, [cvValidatedAt])

  const verify = useCallback(
    async (bundle: AtsBundle, ctl: AbortController) => {
      setPhase({ k: "verifying", bundle })
      try {
        const view = await verifyAtsClient(cv, sourceText, bundle, ctl.signal, cvValidatedAt)
        if (ctl.signal.aborted) return
        previous.current = null
        setPhase({ k: "verified", bundle, view })
        // Se guarda en ESTE navegador (cualquier CV, validado o no) para mostrarla al recargar; si no cabe, no pasa nada.
        setAtsVersion({ generatedAt: new Date().toISOString(), cvStamp: cvStamp(cv), designStamp: designStamp(getDesign()), pdf: { name: bundle.pdf.name, base64: bundle.pdf.base64 }, docx: { name: bundle.docx.name, base64: bundle.docx.base64 }, pages: bundle.pages, view })
        setAtsStatus({ at: new Date().toISOString(), validated: view.validated })
      } catch (e) {
        if (ctl.signal.aborted) return
        toast.error((e as Error).message)
        setPhase({ k: "ready", bundle })
      }
    },
    [cv, sourceText, cvValidatedAt],
  )

  const generate = useCallback(async () => {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    const now = phaseRef.current
    previous.current = now.k === "saved" || now.k === "verified" ? now : previous.current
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

  /** Cancela lo que esté en curso y vuelve a lo que se veía antes (la versión guardada, si había) o al inicio. */
  const cancel = useCallback(() => {
    abort.current?.abort()
    setPhase(previous.current ?? { k: "idle" })
  }, [])

  return { phase, generate, reverify, cancel, hasSummary: !!cv.summary?.trim() }
}
