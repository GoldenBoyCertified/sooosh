"use client"

import { useEffect, useRef } from "react"
import { motion, useReducedMotion } from "motion/react"
import { MOBILE_TABS, type MobileTab } from "@/components/layout/nav-views"
import { cn } from "cn"
import { EFFECT_COLORS } from "@/lib/design-tokens"
import { MOTION, TRANSITION_IN } from "@/lib/motion"

const RED = EFFECT_COLORS["brand-red"]

const TITLE = "relative flex min-h-11 shrink-0 snap-start items-center text-4xl font-semibold tracking-tight whitespace-nowrap transition-colors duration-200 outline-none focus-visible:text-foreground sm:text-5xl"

/**
 * Los títulos del móvil como una fila que se desplaza de lado (Juan, 28-dic-2026), al estilo de App Store o Música: el título de la vista actual va en blanco y los demás, en gris,
 * a su derecha; tocar uno carga su contenido debajo, en esta misma pantalla. Cuidados para el móvil:
 *  - solo se desplaza en horizontal (`overflow-y-hidden`) y NO fija `touch-action`: empezar el gesto sobre la fila no impide desplazar la página hacia abajo;
 *  - `overscroll-x-contain`: el rebote del borde no dispara el «atrás» del navegador ni mueve la página;
 *  - imanes (`snap-x snap-proximity`): cada título se asienta alineado al borde, sin quedar cortado a medias;
 *  - ocupa todo el ancho (sangra los 8 px de la cabecera) para que se vea que sigue a los lados, y el título activo se lleva al inicio sin tocar el scroll vertical;
 *  - objetivos táctiles de 44 px de alto (`min-h-11`) y espacio de 16 px (`gap-4`) entre títulos.
 * Con «reducir movimiento» el desplazamiento automático es instantáneo.
 */
export function TitleRail({ tab, onTab, offers }: { tab: MobileTab; onTab: (v: MobileTab) => void; /** total de ofertas de la app: va en una insignia roja sobre la esquina superior derecha del título «Ofertas» */ offers?: number | null }) {
  const reduce = useReducedMotion()
  const rail = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLButtonElement>(null)

  // Lleva el título actual al inicio de la fila (solo el scroll de la fila; la página no se mueve).
  useEffect(() => {
    const r = rail.current
    const a = active.current
    if (!r || !a) return
    r.scrollTo({ left: Math.max(0, a.offsetLeft - 16), behavior: reduce ? "auto" : "smooth" })
  }, [tab, reduce])

  return (
    <nav aria-label="Secciones" className="-mx-4">
      <div ref={rail} className="no-scrollbar flex snap-x snap-proximity scroll-px-4 items-center gap-4 overflow-x-auto overflow-y-hidden overscroll-x-contain px-4">
        {MOBILE_TABS.map((v) => {
          const on = v.id === tab
          return (
            <button key={v.id} ref={on ? active : undefined} type="button" aria-current={on ? "page" : undefined} onClick={() => !on && onTab(v.id)} className={cn(TITLE, on ? "text-foreground" : "text-foreground/30")}>
              {v.label}
              {v.id === "ofertas" && typeof offers === "number" && (
                // Insignia (Juan, 30-dic-2026): fondo rojo del ícono de la app y borde del color del fondo, para que «recorte» el título. Entra con movimiento y desenfoque; si el número cambia, vuelve a entrar.
                <motion.span
                  key={offers}
                  aria-label={`${offers.toLocaleString("es-CO")} ofertas`}
                  className="absolute top-0 right-0 translate-x-1/2 rounded-full border-2 border-background px-1.5 text-xs leading-5 font-medium tracking-normal text-foreground tabular-nums"
                  style={{ backgroundColor: RED }}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: MOTION.offset, filter: `blur(${MOTION.blur}px)` }}
                  animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
                  transition={TRANSITION_IN}
                >
                  {offers.toLocaleString("es-CO")}
                </motion.span>
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
