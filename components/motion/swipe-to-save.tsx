"use client"

import { useRef, useSyncExternalStore, type ReactNode } from "react"
import { BookmarkIcon } from "@/components/icons"
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "motion/react"
import { cn } from "cn"

const subscribe = (cb: () => void) => {
  const m = window.matchMedia("(pointer: coarse)")
  m.addEventListener("change", cb)
  return () => m.removeEventListener("change", cb)
}
const coarse = () => window.matchMedia("(pointer: coarse)").matches

/** Distancia (px) a la que el gesto cuenta como «hazlo». */
export const SWIPE_COMMIT = 80

/**
 * Deslizar la tarjeta hacia la IZQUIERDA para guardarla o quitarla (solo con dedo; con ratón no existe). Solo a la izquierda: desde el borde izquierdo iOS usa el gesto
 * «volver», que no se puede apagar. Es un atajo: el mismo botón sigue en el detalle. Con «reducir movimiento» no hay gesto (queda el botón del detalle).
 */
export function SwipeToSave({ saved, onToggle, children, className }: { saved: boolean; onToggle: () => void; children: ReactNode; className?: string }) {
  const touch = useSyncExternalStore(subscribe, coarse, () => false)
  const reduce = useReducedMotion()
  const x = useMotionValue(0)
  const hint = useTransform(x, [-SWIPE_COMMIT, -24, 0], [1, 0.4, 0])
  const dragging = useRef(false)
  if (!touch) return <>{children}</>
  return (
    <div className={cn("relative min-w-0 rounded-xl", className)}>
      <div aria-hidden className="absolute inset-0 flex items-center justify-end rounded-xl bg-secondary pr-6 text-secondary-foreground">
        <motion.span style={{ opacity: hint }} className="flex items-center gap-2 text-sm">
          <BookmarkIcon className={cn("size-4", saved && "fill-current")} />
          {saved ? "Quitar" : "Guardar"}
        </motion.span>
      </div>
      <motion.div
        drag={reduce ? false : "x"}
        dragDirectionLock
        dragConstraints={{ left: -SWIPE_COMMIT * 1.4, right: 0 }}
        dragElastic={{ left: 0.2, right: 0 }}
        style={{ x, touchAction: "pan-y" }}
        className="relative bg-background"
        onDragStart={() => {
          dragging.current = true
        }}
        onDragEnd={(_, info) => {
          window.setTimeout(() => (dragging.current = false), 50)
          if (info.offset.x <= -SWIPE_COMMIT) onToggle()
          void animate(x, 0, { type: "spring", stiffness: 500, damping: 40 })
        }}
        // Si se arrastró, el toque al soltar no debe abrir la oferta.
        onClickCapture={(e) => {
          if (dragging.current) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      >
        {children}
      </motion.div>
    </div>
  )
}
