"use client"

import { useEffect, useRef, useState } from "react"
import { MotionConfig, motion } from "motion/react"
import { PdfPage } from "@/components/settings/pdf-page"
import { Badge } from "@/components/ui/badge"
import { Spinner } from "@/components/ui/spinner"
import { designPreviewClient, type DesignPreview } from "@/lib/ats/client"
import { useAtsDesign } from "@/lib/ats/design-store"
import { cvStamp } from "@/lib/ats/local-version"
import { MOTION } from "@/lib/motion"
import { useSearchProfile } from "@/lib/profile/search-profile"

/**
 * Vista previa EN VIVO (Juan, 2-dic-2026): solo las hojas (sin barra de desplazamiento y con las esquinas muy redondeadas), sin panel, borde ni fondo, UNA DEBAJO DE OTRA y GRANDES (al ancho disponible, hasta 56 rem): se ve cada hoja de cerca y, para ver el resto de una hoja o la siguiente, se
 * hace scroll vertical. La hoja que se está viendo (la más cercana al centro) se indica abajo («Hoja 2 de 3»); las hojas se asientan suavemente al terminar el scroll (`snap-proximity`) y cada una aparece con un deslizamiento corto
 * al entrar en pantalla (motion: solo opacidad y desplazamiento; con «reducir movimiento», solo opacidad). Cada cambio de diseño pide el PDF real al servidor (~70–175 ms medidos con la hoja de ejemplo) y mientras llega se
 * siguen viendo las hojas anteriores, así no parpadea. Un clic en el espacio vacío cierra el panel.
 */
export function DesignPreviewLayer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const design = useAtsDesign()
  const cv = useSearchProfile()?.cv ?? null
  const key = JSON.stringify([design, cv ? cvStamp(cv) : "ejemplo"])
  const [last, setLast] = useState<{ key: string; preview: DesignPreview } | null>(null)
  const [error, setError] = useState("")
  const [current, setCurrent] = useState(1)
  const scroller = useRef<HTMLDivElement>(null)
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
  }, [shown])

  const pages = shown?.pages ?? 1
  const at = Math.min(current, pages)

  return (
    <MotionConfig reducedMotion="user">
      <div className="pointer-events-none relative flex min-h-0 min-w-0 flex-1 items-stretch justify-center">
        {error ? (
          <p role="alert" className="pointer-events-auto self-center text-sm text-destructive">
            {error}
          </p>
        ) : shown ? (
          <div
            ref={scroller}
            tabIndex={0}
            role="region"
            aria-label="Hojas del CV: usa el scroll o las flechas para ver todas"
            onClick={(e) => e.target === e.currentTarget || (e.target as HTMLElement).dataset.gap !== undefined ? onClose() : undefined}
            className="pointer-events-auto no-scrollbar flex min-h-0 w-full snap-y snap-proximity flex-col items-center overflow-y-auto overscroll-contain p-4 pb-20 outline-none md:p-6 md:pb-20"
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
                  <PdfPage bytes={shown.bytes} page={n} label={`Hoja ${n} de ${pages} del CV`} />
                </motion.div>
              ))}
            </div>
          </div>
        ) : (
          <p className="flex items-center justify-center gap-2 self-center text-sm text-muted-foreground">
            <Spinner /> Preparando la vista previa…
          </p>
        )}
        {shown && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 flex items-center justify-center gap-2" aria-live="polite">
            <Badge variant="secondary">
              Hoja {at} de {pages}
            </Badge>
            {pending && <Spinner aria-label="Actualizando la hoja" />}
            {(shown.sample || !cv) && <span className="text-xs text-muted-foreground">CV de ejemplo</span>}
          </div>
        )}
      </div>
    </MotionConfig>
  )
}
