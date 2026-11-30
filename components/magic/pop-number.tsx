"use client"

import { useState } from "react"
import { motion, useReducedMotion } from "motion/react"
import { POP, POP_IN, POP_OUT, popPlan, type PopChar } from "@/lib/number-pop"

const delayOf = (stagger: PopChar["stagger"]) => stagger * POP.stagger

/**
 * Número con el efecto «number pop-in» de transitions.dev (P9), replicado a partir de su CSS y su código (detalle y excepción de `scale` en `lib/number-pop.ts`; pedido de Juan, 30-nov-2026). Cada dígito que
 * cambia gira en un tambor: el viejo sale hacia arriba y el nuevo sube, retrocede y se asienta con un pequeño rebote; los dos últimos dígitos entran escalonados y los iniciales que no cambian se quedan quietos.
 * Al montarse (`from` vacío) todos los dígitos entran: así el efecto sale siempre, también al recargar la página. `from` es el valor con el que se arranca, para que al volver a mostrarse un número que se
 * ocultó (y cambió) los dígitos giren desde el viejo hasta el nuevo. Con «reducir movimiento» el número cambia sin animar. Lectores de pantalla: se lee el número completo una sola vez.
 */
export function PopNumber({ value, from, className }: { /** el número, como texto («97») */ value: string; /** el número con el que arrancar (por defecto, ninguno: entran todos los dígitos) */ from?: string; className?: string }) {
  const reduce = useReducedMotion()
  // Lo anterior se guarda en el estado (no en un ref): al cambiar `value`, lo que era «actual» pasa a ser «anterior».
  const [shown, setShown] = useState({ prev: from ?? "", cur: value })
  if (shown.cur !== value) setShown({ prev: shown.cur, cur: value })
  const prev = shown.cur === value ? shown.prev : shown.cur
  const base = `inline-flex items-baseline tabular-nums ${className ?? ""}`
  if (reduce) return <span className={base}>{value}</span>
  return (
    // La clave reinicia la animación en cada cambio de número.
    <span key={value} className={base} role="text" aria-label={value}>
      {popPlan(prev, value).map((c, i) =>
        c.kind === "same" ? (
          <span key={i} aria-hidden>
            {c.char}
          </span>
        ) : (
          <span key={i} className="relative inline-block" aria-hidden>
            {c.old && (
              <motion.span
                className="pointer-events-none absolute inset-0 text-center"
                initial={{ y: POP_OUT.y[0], scale: POP_OUT.scale[0], opacity: POP_OUT.opacity[0], filter: POP_OUT.blur[0] }}
                animate={{ y: POP_OUT.y, scale: POP_OUT.scale, opacity: POP_OUT.opacity, filter: POP_OUT.blur }}
                transition={{ duration: POP.exitDur, ease: "linear", times: POP_OUT.times, delay: delayOf(c.stagger) }}
              >
                {c.old}
              </motion.span>
            )}
            <motion.span
              className="inline-block"
              initial={{ y: POP_IN.y[0], scale: POP_IN.scale[0], opacity: POP_IN.opacity[0], filter: POP_IN.blur[0] }}
              animate={{ y: POP_IN.y, scale: POP_IN.scale, opacity: POP_IN.opacity, filter: POP_IN.blur }}
              transition={{ duration: POP.dur, ease: "linear", times: POP_IN.times, delay: delayOf(c.stagger) + POP.enterDelay }}
            >
              {c.char}
            </motion.span>
          </span>
        ),
      )}
    </span>
  )
}
