"use client"

import { useEffect, useState } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { PdfPage } from "@/components/settings/pdf-page"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { designPreviewClient, type DesignPreview } from "@/lib/ats/client"
import { useAtsDesign } from "@/lib/ats/design-store"
import { cvStamp } from "@/lib/ats/local-version"
import { MOTION } from "@/lib/motion"
import { useSearchProfile } from "@/lib/profile/search-profile"

/**
 * Vista previa EN VIVO (Juan, 2-dic-2026): solo la hoja, sin panel, borde ni fondo; una hoja a la vez, con un botón a cada lado para pasar de hoja. Cada cambio de diseño pide el PDF real al servidor (que tiene el Chromium
 * abierto: ~70–175 ms medidos con la hoja de ejemplo) y mientras llega la hoja nueva se sigue viendo la anterior, así no parpadea. Al pasar de hoja, la nueva entra deslizándose y la vieja sale (el mismo movimiento de las
 * hojas de «Your resume»: solo opacidad y desplazamiento; con «reducir movimiento», solo opacidad).
 */
export function DesignPreviewLayer({ open }: { open: boolean }) {
  const design = useAtsDesign()
  const cv = useSearchProfile()?.cv ?? null
  const key = JSON.stringify([design, cv ? cvStamp(cv) : "ejemplo"])
  const [last, setLast] = useState<{ key: string; preview: DesignPreview } | null>(null)
  const [error, setError] = useState("")
  const [page, setPage] = useState(1)
  const [dir, setDir] = useState(1)
  const shown = last?.preview ?? null
  const pending = !!shown && last?.key !== key && !error

  useEffect(() => {
    if (!open) return
    const ctl = new AbortController()
    const t = setTimeout(() => {
      designPreviewClient(cv, ctl.signal)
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se pide al abrir y cuando cambia el diseño o el CV
  }, [open, key])

  const pages = shown?.pages ?? 1
  const at = Math.min(page, pages)
  const go = (n: number) => {
    setDir(n > at ? 1 : -1)
    setPage(Math.min(Math.max(1, n), pages))
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="pointer-events-none flex min-h-0 min-w-0 flex-1 items-center justify-center gap-2 p-4 md:gap-4 md:p-6">
        <Button type="button" variant="outline" size="icon" aria-label="Hoja anterior" className="pointer-events-auto shrink-0 bg-background" disabled={at <= 1} onClick={() => go(at - 1)}>
          <ChevronLeftIcon />
        </Button>
        <div className="flex h-full min-w-0 flex-1 flex-col items-center gap-3">
          <div className="relative min-h-0 w-full flex-1">
            {error ? (
              <p role="alert" className="pointer-events-auto text-sm text-destructive">
                {error}
              </p>
            ) : shown ? (
              <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                <motion.div
                  key={at}
                  custom={dir}
                  initial={{ opacity: 0, x: dir * 48 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: dir * -48 }}
                  transition={{ x: MOTION.spring, opacity: { duration: MOTION.enter, ease: MOTION.ease } }}
                  className="absolute inset-0"
                >
                  <PdfPage bytes={shown.bytes} page={at} label={`Hoja ${at} de ${pages} del CV`} />
                </motion.div>
              </AnimatePresence>
            ) : (
              <p className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Preparando la vista previa…
              </p>
            )}
          </div>
          <div className="pointer-events-auto flex items-center gap-2" aria-live="polite">
            <Badge variant="secondary">
              Hoja {at} de {pages}
            </Badge>
            {pending && shown && <Spinner aria-label="Actualizando la hoja" />}
            {(shown?.sample || !cv) && shown && <span className="text-xs text-muted-foreground">CV de ejemplo</span>}
          </div>
        </div>
        <Button type="button" variant="outline" size="icon" aria-label="Hoja siguiente" className="pointer-events-auto shrink-0 bg-background" disabled={at >= pages} onClick={() => go(at + 1)}>
          <ChevronRightIcon />
        </Button>
      </div>
    </MotionConfig>
  )
}
