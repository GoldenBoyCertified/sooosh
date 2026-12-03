"use client"

import { useEffect, useState } from "react"
import { SheetsViewer } from "@/components/settings/sheets-viewer"
import { designPreviewClient, type DesignPreview } from "@/lib/ats/client"
import { useAtsDesign } from "@/lib/ats/design-store"

/**
 * Vista previa EN VIVO de «Personalizar diseño» (Juan, 2-dic-2026): siempre con el CV de ejemplo en inglés (nunca los datos de la persona). Cada cambio de diseño pide el PDF real al servidor (que tiene el Chromium
 * abierto: ~70–175 ms medidos con la hoja de ejemplo) con 120 ms de pausa; el visor (`SheetsViewer`) mantiene las hojas anteriores mientras llega la nueva.
 */
export function DesignPreviewLayer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const design = useAtsDesign()
  const key = JSON.stringify(design)
  const [last, setLast] = useState<{ key: string; preview: DesignPreview } | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!open) return
    const ctl = new AbortController()
    const t = setTimeout(() => {
      designPreviewClient(null, ctl.signal)
        .then((p) => {
          if (ctl.signal.aborted) return
          setLast({ key, preview: p })
          setError("")
        })
        .catch((e: Error) => {
          if (ctl.signal.aborted || e.name === "AbortError") return
          setError(e.message)
        })
    }, 120)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [open, key])

  return <SheetsViewer preview={last?.preview ?? null} pending={!!last && last.key !== key && !error} error={error} onEmptyClick={onClose} />
}
