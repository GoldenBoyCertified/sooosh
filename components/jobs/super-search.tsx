"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { AnimatePresence, motion, useReducedMotion } from "motion/react"
import { EllipsisIcon, SearchIcon } from "@/components/icons"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { MOTION } from "@/lib/motion"
import { cn } from "cn"

/**
 * El «súper buscador» del móvil (Juan, 28-dic-2026): campo sin borde, de un gris sólido neutral (`bg-accent`), que filtra mientras se escribe, con tres puntos al extremo derecho
 * que abren el menú (vistas, agregar un enlace, filtros, perfil…). Es el `InputGroup` de shadcn tal cual, solo con clases. Acoplado al pie lleva fondo translúcido con desenfoque.
 */
export function SuperSearch({ id, value, onChange, onEnter, placeholder, label, onMore, moreBadge = 0, glass = false }: {
  id: string
  value: string
  onChange: (value: string) => void
  onEnter?: () => void
  placeholder: string
  label: string
  onMore: () => void
  /** cuántas cosas piden atención en el menú (filtros activos, avisos): se dice en el nombre del botón, sin marca de color */
  moreBadge?: number
  /** acoplado al pie: fondo translúcido y desenfoque del contenido que pasa por detrás */
  glass?: boolean
}) {
  return (
    <InputGroup className={cn("h-14 rounded-2xl border-0 pointer-coarse:h-14", glass ? "bg-accent/80 backdrop-blur-xl dark:bg-accent/80" : "bg-accent dark:bg-accent")}>
      <InputGroupAddon>
        <SearchIcon aria-hidden className="size-5" />
      </InputGroupAddon>
      <InputGroupInput id={id} type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onEnter?.()} enterKeyHint="search" />
      <InputGroupAddon align="inline-end">
        <InputGroupButton size="icon-sm" aria-label={moreBadge > 0 ? `Menú (${moreBadge} pendientes)` : "Menú"} aria-haspopup="dialog" className="relative size-10 rounded-xl pointer-coarse:after:absolute pointer-coarse:after:size-11" onClick={onMore}>
          <EllipsisIcon aria-hidden className="size-5" />
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}

/** Alto del buscador (`h-14`): el hueco que deja arriba para que el contenido no salte cuando baja. */
const SLOT = "h-14"
/** Histéresis (en px) sobre el borde inferior del hueco: baja cuando pasa de -DOCK, vuelve cuando supera +UNDOCK; entre los dos no cambia, así no parpadea. */
const DOCK = 8
const UNDOCK = 24

/**
 * Lleva el buscador de arriba al pie al desplazarse (Juan, 28-dic-2026: «lo único sticky abajo es el buscador»).
 *
 * La decisión depende SOLO de dónde está el hueco de arriba en la pantalla (no de un estado que se arrastra): se recalcula con el scroll, al cambiar el tamaño de la página
 * (`ResizeObserver`: cambiar de vista, filtrar, cerrar un panel), al girar el teléfono y cuando cambia `resetKey` (otra vista: vuelve arriba y se recalcula). Así nunca queda el
 * hueco vacío con el buscador abajo, el fallo que se vio al cambiar de vista desde el menú estando abajo. Mientras la persona escribe (foco) o hay texto (`keep`) no se mueve
 * de abajo a arriba, porque cambiarlo de sitio le cerraría el teclado.
 *
 * Movimiento: al cambiar de sitio sale con opacidad, desenfoque y un pequeño desplazamiento, y entra igual desde el otro lado (sin escalar). Con «reducir movimiento», solo opacidad.
 */
export function DockedSearch({ children, keep, resetKey, bottomClass = "bottom-4" }: { children: (where: "top" | "bottom") => ReactNode; /** hay texto escrito: no se devuelve arriba */ keep: boolean; /** cambia al cambiar de vista */ resetKey: string; bottomClass?: string }) {
  const reduce = useReducedMotion()
  const slot = useRef<HTMLDivElement>(null)
  const [where, setWhere] = useState<"top" | "bottom">("top")
  const hold = useRef(false)
  const recheck = useRef<() => void>(() => {})

  useEffect(() => {
    const read = () => {
      const bottom = slot.current?.getBoundingClientRect().bottom
      if (bottom === undefined) return
      setWhere((w) => {
        // El foco se LEE en el momento (no se guarda): si el campo que lo tenía se desmontó, iOS no avisa del blur y un estado guardado quedaba «con foco» para siempre (hueco arriba).
        const typing = document.activeElement instanceof HTMLInputElement && !!document.activeElement.closest("[data-docked-search]")
        if (w === "top") return bottom < -DOCK && !typing ? "bottom" : "top"
        if (typing || hold.current) return "bottom"
        return bottom > UNDOCK ? "top" : "bottom"
      })
    }
    recheck.current = read
    read()
    const ro = new ResizeObserver(read)
    ro.observe(document.documentElement)
    window.addEventListener("scroll", read, { passive: true })
    window.addEventListener("resize", read)
    // Red de seguridad: iOS (sobre todo instalada como app) a veces se salta eventos de scroll o de foco. Mientras el buscador está abajo se revisa su posición cada 400 ms (una lectura barata)
    // para que, pase lo que pase, converja: llegar arriba SIEMPRE lo devuelve a su sitio.
    const poll = window.setInterval(read, 400)
    return () => {
      window.clearInterval(poll)
      ro.disconnect()
      window.removeEventListener("scroll", read)
      window.removeEventListener("resize", read)
    }
  }, [resetKey, keep])

  useEffect(() => {
    hold.current = keep
    recheck.current()
  }, [keep])

  // Otra vista: la página vuelve al inicio, así que el buscador también (salvo que haya texto escrito).
  useEffect(() => {
    if (!hold.current) setWhere("top")
  }, [resetKey])

  const hidden = reduce ? { opacity: 0 } : { opacity: 0, y: MOTION.offset * 2, filter: `blur(${MOTION.blur * 2}px)` }
  // Al terminar se quita el filtro por completo: un `filter` en el contenedor (aunque sea blur(0)) anula el `backdrop-filter` del cristal del buscador.
  const shown = reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none" } }
  const spring = reduce ? { duration: 0 } : { type: "spring" as const, stiffness: 420, damping: 34, mass: 0.8 }
  const track = { "data-docked-search": "", onBlurCapture: () => { setTimeout(() => recheck.current(), 0) } }
  return (
    <>
      <div ref={slot} className={cn("relative", SLOT)}>
        <AnimatePresence initial={false}>
          {where === "top" && (
            <motion.div key="top" className="absolute inset-0" initial={hidden} animate={shown} exit={hidden} transition={spring} {...track}>
              {children("top")}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence initial={false}>
        {where === "bottom" && (
          <motion.div key="docked-search" className={cn("fixed inset-x-4 z-20", bottomClass)} initial={hidden} animate={shown} exit={hidden} transition={spring} {...track}>
            {children("bottom")}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
