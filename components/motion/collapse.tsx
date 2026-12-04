"use client"

import { motion, useReducedMotion } from "motion/react"
import { useState, type ReactNode } from "react"
import { MOTION } from "@/lib/motion"

/**
 * Contenido plegable con movimiento (Juan, 4-dic-2026): la altura crece o se recoge con la curva suave de la app y el contenido se desvanece un poco antes de cerrar y un poco después de abrir. El contenido
 * SIGUE MONTADO al cerrar (sus campos existen y guardan sus valores; la tarjeta de avance puede llegar a ellos) pero cerrado queda oculto, fuera del orden de tabulación y de los lectores de pantalla (`inert`).
 * Con «reducir movimiento» abre y cierra al instante. Mientras se anima recorta el contenido; ya abierto, no (así los anillos de foco no se cortan).
 */
export function Collapse({ open, children, className }: { open: boolean; children: ReactNode; className?: string }) {
  const reduce = useReducedMotion()
  const [settled, setSettled] = useState(open)
  const seconds = reduce ? 0 : open ? MOTION.collapseOpen : MOTION.collapseClose
  return (
    <motion.div
      initial={false}
      animate={open ? { height: "auto", opacity: 1 } : { height: 0, opacity: 0 }}
      transition={{ height: { duration: seconds, ease: MOTION.ease }, opacity: { duration: seconds * 0.7, ease: "easeOut", delay: open ? seconds * 0.25 : 0 } }}
      onAnimationStart={() => setSettled(false)}
      onAnimationComplete={() => setSettled(open)}
      style={{ overflow: open && settled ? "visible" : "hidden" }}
      inert={!open}
      aria-hidden={!open}
      className={className}
    >
      {children}
    </motion.div>
  )
}
