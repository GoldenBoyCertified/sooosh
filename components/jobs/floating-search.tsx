"use client"

import { useEffect, useState, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { MOTION } from "@/lib/motion"

/** Qué hace la persona con el scroll: «top» = arriba del todo; «up» = sube; «down» = baja. */
export type ScrollIntent = "top" | "up" | "down"

const TOP = 24
const STEP = 8

/**
 * Sigue el scroll de un elemento (o de la ventana con `"window"`) y dice si la persona está arriba del todo, subiendo o bajando. Cambia de «up» a «down» solo tras recorrer
 * unos píxeles (así un temblor del dedo o de la rueda no hace parpadear la barra). `undefined` = el elemento aún no existe.
 */
export function useScrollIntent(target: HTMLElement | "window" | null | undefined): ScrollIntent {
  const [intent, setIntent] = useState<ScrollIntent>("top")
  useEffect(() => {
    if (!target) return
    const node: HTMLElement | Window = target === "window" ? window : target
    const pos = () => (target === "window" ? window.scrollY : target.scrollTop)
    let last = pos()
    const read = () => {
      const now = pos()
      if (now < TOP) {
        last = now
        return setIntent("top")
      }
      const delta = now - last
      if (Math.abs(delta) < STEP) return
      last = now
      setIntent(delta < 0 ? "up" : "down")
    }
    read()
    node.addEventListener("scroll", read, { passive: true })
    return () => node.removeEventListener("scroll", read)
  }, [target])
  return intent
}

/**
 * El buscador flotante: no tiene fondo propio (solo flotan el campo y el botón de filtros, cada uno con su gris), así que las tarjetas pasan por detrás sin corte. Aparece al subir
 * el scroll —entra desde abajo con desenfoque— y se va al bajar. Se queda a la vista mientras la persona escribe (foco o texto). Con «reducir movimiento» aparece sin animar.
 */
export function FloatingSearch({ intent, keep, always = false, resetKey = "floating-search", className, children }: { intent: ScrollIntent; /** hay texto escrito: no se esconde */ keep: boolean; /** anclado: siempre visible (escritorio); solo entra con movimiento al llegar */ always?: boolean; /** al cambiar, la barra vuelve a entrar con movimiento (p. ej. al cambiar de vista) */ resetKey?: string; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  const [focused, setFocused] = useState(false)
  const show = always || (intent !== "top" && (intent === "up" || keep || focused))
  const hidden = reduce ? { opacity: 0 } : { opacity: 0, y: MOTION.offset * 2.4, filter: `blur(${MOTION.blur * 2}px)` }
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key={resetKey}
          initial={hidden}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={hidden}
          transition={{ duration: reduce ? 0 : MOTION.enter, ease: MOTION.ease }}
          onFocusCapture={() => setFocused(true)}
          onBlurCapture={() => setFocused(false)}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
