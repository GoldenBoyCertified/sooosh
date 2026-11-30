"use client"

import type { ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { MOTION, TRANSITION_IN, TRANSITION_OUT, TRANSITION_SOFT } from "@/lib/motion"

/**
 * Bloque de una pantalla cuyas piezas aparecen, desaparecen o cambian de alto: cuando algo cambia, el bloque se DESLIZA a su nueva posición con el resorte suave de la app (`MOTION.spring`, el de
 * las posiciones) en vez de saltar (Juan, 30-nov-2026). Solo se anima la posición (`layout="position"`), nunca el tamaño, así que ningún texto se estira. Con `presence`, además entra y sale con
 * desenfoque + desplazamiento (como `BlurReveal`); úsalo dentro de `FlowPresence`. Con «reducir movimiento» no anima nada.
 */
export function FlowBlock({ presence = false, className, children }: { presence?: boolean; className?: string; children: ReactNode }) {
  const reduce = useReducedMotion()
  if (reduce) return <div className={className}>{children}</div>
  const hidden = { opacity: 0, y: MOTION.offset, filter: `blur(${MOTION.blur}px)` }
  return (
    <motion.div
      layout="position"
      transition={{ layout: MOTION.spring }}
      className={className}
      {...(presence
        ? {
            initial: hidden,
            animate: { opacity: 1, y: 0, filter: "blur(0px)", transition: { ...TRANSITION_IN, layout: MOTION.spring } },
            exit: { ...hidden, transition: TRANSITION_OUT },
          }
        : {})}
    >
      {children}
    </motion.div>
  )
}

/**
 * Muestra u oculta bloques (`FlowBlock presence key=…`). Al salir, el bloque se saca del flujo de inmediato (`popLayout`) y se difumina mientras los demás se deslizan a su sitio: nada salta.
 * El contenedor debe ser `relative`. Con «reducir movimiento» solo se muestra u oculta.
 */
export function FlowPresence({ children }: { children: ReactNode }) {
  const reduce = useReducedMotion()
  if (reduce) return <>{children}</>
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {children}
    </AnimatePresence>
  )
}

/** Espacio (px) que `gap-6` deja entre los bloques de una pantalla: `FlowCollapse` lo cede junto con su alto para que no quede un salto al desmontarse. */
export const FLOW_GAP = 24

/**
 * Oculta o muestra un bloque COLAPSANDO su alto (y el espacio que lo separa del siguiente) mientras se desvanece y se desenfoca, con la duración más lenta de la app (`TRANSITION_SOFT`, 0,9 s):
 * lo de abajo sube de forma continua, sin saltos ni superposiciones (Juan, 30-nov-2026: «con mucha suavidad»). Para bloques que desaparecen del todo mientras el resto sigue visible. Úsalo en una
 * pantalla con el contenido anclado arriba. Con «reducir movimiento» solo se muestra u oculta.
 */
export function FlowCollapse({ show, children }: { show: boolean; children: ReactNode }) {
  const reduce = useReducedMotion()
  if (reduce) return show ? <div>{children}</div> : null
  const closed = { height: 0, opacity: 0, marginBottom: -FLOW_GAP, filter: `blur(${MOTION.blur}px)` }
  const open = { height: "auto", opacity: 1, marginBottom: 0, filter: "blur(0px)" }
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div className="overflow-hidden" initial={closed} animate={{ ...open, transition: TRANSITION_SOFT }} exit={{ ...closed, transition: TRANSITION_SOFT }}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
