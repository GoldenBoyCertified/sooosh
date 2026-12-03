"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { MotionConfig, motion } from "motion/react"
import { PdfPage } from "@/components/settings/pdf-page"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import type { DesignPreview } from "@/lib/ats/client"
import { MOTION } from "@/lib/motion"

/**
 * El visor de hojas de la vista previa (Ajustes y pantalla de resultado ATS): solo las hojas, sin panel, borde ni fondo, UNA DEBAJO DE OTRA y GRANDES (al ancho disponible, hasta 56 rem), con scroll vertical sin barra y
 * esquinas muy redondeadas. La hoja que se está viendo (la más cercana al centro) se indica abajo («Hoja 2 de 3»); las hojas se asientan suavemente al terminar el scroll (`snap-proximity`) y cada una entra con un
 * deslizamiento corto (motion: solo opacidad y desplazamiento; con «reducir movimiento», solo opacidad). Mientras llega un PDF nuevo se siguen viendo las hojas anteriores (`pending`), así no parpadea.
 * Un clic en el espacio vacío llama a `onEmptyClick` (en Ajustes cierra el panel).
 */
export function SheetsViewer({ preview, pending = false, error = "", loadingText = "Preparando la vista previa…", note, onEmptyClick }: { preview: DesignPreview | null; pending?: boolean; error?: string; loadingText?: string; /** texto pequeño junto al indicador de hoja */ note?: ReactNode; onEmptyClick?: () => void }) {
  const [current, setCurrent] = useState(1)
  const scroller = useRef<HTMLDivElement>(null)

  // La hoja «actual» es la más cercana al centro de lo que se ve.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let raf = 0
    const update = () => {
      raf = 0
      const mid = el.getBoundingClientRect().top + el.clientHeight / 2
      let best = 1
      let dist = Infinity
      el.querySelectorAll<HTMLElement>("[data-sheet]").forEach((s) => {
        const r = s.getBoundingClientRect()
        const d = Math.abs(r.top + r.height / 2 - mid)
        if (d < dist) {
          dist = d
          best = Number(s.dataset.sheet)
        }
      })
      setCurrent(best)
    }
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update)
    }
    el.addEventListener("scroll", onScroll, { passive: true })
    update()
    return () => {
      el.removeEventListener("scroll", onScroll)
      if (raf) cancelAnimationFrame(raf)
    }
  }, [preview])

  const pages = preview?.pages ?? 1
  const at = Math.min(current, pages)

  return (
    <MotionConfig reducedMotion="user">
      <div className="pointer-events-none relative flex min-h-0 min-w-0 flex-1 items-stretch justify-center">
        {error ? (
          <p role="alert" className="pointer-events-auto self-center text-sm text-destructive">
            {error}
          </p>
        ) : preview ? (
          <div
            ref={scroller}
            tabIndex={0}
            role="region"
            aria-label="Hojas del CV: usa el scroll o las flechas para ver todas"
            onClick={(e) => (e.target === e.currentTarget || (e.target as HTMLElement).dataset.gap !== undefined) && onEmptyClick?.()}
            className="no-scrollbar pointer-events-auto flex min-h-0 w-full snap-y snap-proximity flex-col items-center overflow-y-auto overscroll-contain p-4 pb-20 outline-none md:p-6 md:pb-20"
          >
            <div data-gap className="flex w-full max-w-4xl flex-col gap-6">
              {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
                <motion.div
                  key={n}
                  data-sheet={n}
                  className="snap-start scroll-mt-6"
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ root: scroller, once: true, amount: 0.05 }}
                  transition={{ y: MOTION.spring, opacity: { duration: MOTION.enter, ease: MOTION.ease } }}
                >
                  <PdfPage bytes={preview.bytes} page={n} label={`Hoja ${n} de ${pages} del CV`} />
                </motion.div>
              ))}
            </div>
          </div>
        ) : (
          <p className="flex items-center justify-center gap-2 self-center text-sm text-muted-foreground">
            <Spinner /> {loadingText}
          </p>
        )}
        {preview && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex items-center justify-center gap-2" aria-live="polite">
            <Badge variant="secondary">
              Hoja {at} de {pages}
            </Badge>
            {pending && <Spinner aria-label="Actualizando la hoja" />}
            {note}
          </div>
        )}
      </div>
    </MotionConfig>
  )
}
