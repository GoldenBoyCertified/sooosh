"use client"

import { useMemo } from "react"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import { MOTION } from "@/lib/motion"
import { cn } from "@/lib/utils"

/** Las líneas de cada hoja (anchos de la escala de Tailwind, sin valores arbitrarios): se parece a un texto, no a un CV concreto. */
const LINES = ["w-full", "w-3/5", "w-full", "w-4/5", "w-full", "w-2/3", "w-4/5"] as const

/**
 * PageStack — hojas en blanco que van naciendo a la derecha mientras se arma el CV (Juan, 1-dic-2026): cada avance (`count`) suma una hoja que aparece con un deslizamiento suave y sus líneas
 * se «escriben» una tras otra; las demás se corren a la izquierda dándole espacio y la más vieja se va desvaneciendo. Solo se muestran las últimas `visible`. Son dibujos genéricos (líneas grises):
 * nunca muestran texto del CV, que aún no existe. Solo opacity y translate (nada de scale); con «reducir movimiento» las hojas cambian solo de opacidad.
 */
export function PageStack({ count, visible = 3, compact = false, className }: { /** hojas reveladas hasta ahora (1 = la primera) */ count: number; visible?: number; /** versión pequeña, para tarjetas angostas */ compact?: boolean; className?: string }) {
  const pages = useMemo(() => Array.from({ length: Math.max(1, count) }, (_, i) => i).slice(-visible), [count, visible])
  const current = Math.max(1, count) - 1
  return (
    <MotionConfig reducedMotion="user">
      <div aria-hidden className={cn("flex items-center justify-center gap-3 overflow-hidden", compact ? "h-20" : "h-28", className)}>
        <AnimatePresence mode="popLayout" initial>
          {pages.map((n) => {
            const lineOpacity = n === current ? 1 : 0.6
            return (
            <motion.div
              key={n}
              layout="position"
              initial={{ opacity: 0, x: 48 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -48 }}
              transition={{ layout: MOTION.spring, x: { ...MOTION.spring }, opacity: { duration: MOTION.enter, ease: MOTION.ease } }}
              className={cn("flex aspect-5/7 shrink-0 flex-col rounded-lg border bg-card transition-colors duration-500", compact ? "w-12 gap-1 p-2" : "w-16 gap-1.5 p-2.5", n === current ? "border-ring" : "border-border")}
            >
              {LINES.map((w, i) => (
                <motion.span
                  key={i}
                  className={cn("block h-1 rounded-full bg-muted", w)}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: lineOpacity }}
                  transition={{ duration: MOTION.enter, ease: MOTION.ease, delay: i * MOTION.wordStagger * 2 }}
                />
              ))}
            </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </MotionConfig>
  )
}
