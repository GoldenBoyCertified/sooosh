"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { EllipsisIcon, SearchIcon } from "@/components/icons"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { MOTION } from "@/lib/motion"

/**
 * El «súper buscador» del móvil (Juan, 28-dic-2026): campo sin borde, de un gris sólido neutral (`bg-accent`), que filtra mientras se escribe, con tres puntos al extremo derecho
 * que abren el panel de opciones (agregar un enlace, filtros, perfil, ajustes…). Es el `InputGroup` de shadcn tal cual, solo con clases.
 */
export function SuperSearch({ id, value, onChange, onEnter, placeholder, label, onMore, moreBadge = 0 }: {
  id: string
  value: string
  onChange: (value: string) => void
  onEnter?: () => void
  placeholder: string
  label: string
  onMore: () => void
  /** cuántos filtros hay activos (se avisa en el nombre del botón, no solo con color) */
  moreBadge?: number
}) {
  return (
    <InputGroup className="h-12 rounded-2xl border-0 bg-accent pointer-coarse:h-12 dark:bg-accent">
      <InputGroupAddon>
        <SearchIcon aria-hidden className="size-4" />
      </InputGroupAddon>
      <InputGroupInput id={id} type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onEnter?.()} enterKeyHint="search" />
      <InputGroupAddon align="inline-end">
        <InputGroupButton size="icon-sm" aria-label={moreBadge > 0 ? `Más opciones (${moreBadge} filtros activos)` : "Más opciones"} aria-haspopup="dialog" className="relative size-9 rounded-lg pointer-coarse:after:absolute pointer-coarse:after:size-11" onClick={onMore}>
          <EllipsisIcon aria-hidden className="size-5" />
          {moreBadge > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-primary" />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}

/** Lo que mide el buscador (el hueco que deja arriba para que el contenido no salte cuando baja): `h-12`. */
const SLOT = "h-12"
/** Hasta dónde se baja el scroll antes de pasar el buscador al pie, y hasta dónde se sube para devolverlo (con holgura para que no parpadee). */
const LEAVE = 8
const BACK = 24

/**
 * Lleva el buscador de arriba al pie al desplazarse (Juan, 28-dic-2026: «lo único sticky abajo es el buscador»). Arriba vive en su sitio, bajo el título. Cuando su hueco sale de
 * la pantalla, el buscador aparece fijo sobre la barra inferior: entra desde abajo con un resorte corto y con desenfoque que se aclara (sin escalar: la regla de movimiento de la app); arriba queda su hueco vacío
 * (el contenido no salta). Al volver al principio, regresa. Si la persona está escribiendo (foco o texto) se queda abajo: cambiarlo de sitio le quitaría el teclado. Con «reducir
 * movimiento» cambia de sitio sin animar.
 */
export function DockedSearch({ children, keep, bottomClass = "bottom-16" }: { children: (where: "top" | "bottom") => ReactNode; /** hay texto escrito: no se devuelve arriba */ keep: boolean; bottomClass?: string }) {
  const reduce = useReducedMotion()
  const slot = useRef<HTMLDivElement>(null)
  const [where, setWhere] = useState<"top" | "bottom">("top")
  const [focused, setFocused] = useState(false)
  useEffect(() => {
    const read = () => {
      const bottom = slot.current?.getBoundingClientRect().bottom ?? 1
      setWhere((w) => (w === "top" ? (bottom < -LEAVE ? "bottom" : "top") : window.scrollY < BACK && !focused && !keep ? "top" : "bottom"))
    }
    read()
    window.addEventListener("scroll", read, { passive: true })
    return () => window.removeEventListener("scroll", read)
  }, [focused, keep])
  const enter = reduce ? { opacity: 0 } : { opacity: 0, y: MOTION.offset * 4, filter: `blur(${MOTION.blur * 2}px)` }
  return (
    <>
      <div ref={slot} className={SLOT} onFocusCapture={() => setFocused(true)} onBlurCapture={() => setFocused(false)}>
        {where === "top" && children("top")}
      </div>
      <AnimatePresence>
        {where === "bottom" && (
          <motion.div
            key="docked-search"
            className={`fixed inset-x-2 z-20 ${bottomClass}`}
            initial={enter}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={enter}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 32, mass: 0.8 }}
            onFocusCapture={() => setFocused(true)}
            onBlurCapture={() => setFocused(false)}
          >
            {children("bottom")}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
