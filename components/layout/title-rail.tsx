"use client"

import { useEffect, useRef } from "react"
import Link from "next/link"
import { useReducedMotion } from "motion/react"
import { NAV_VIEWS, type NavView } from "@/components/layout/nav-views"
import { cn } from "cn"

/** Las secciones que no son una vista de esta pantalla: abren su propia página. */
const PAGES = [
  { href: "/cv", label: "Your resume" },
  { href: "/ajustes", label: "Ajustes" },
] as const

const TITLE = "relative flex min-h-11 shrink-0 snap-start items-center text-3xl font-semibold tracking-tight whitespace-nowrap transition-colors duration-200 outline-none focus-visible:text-foreground sm:text-4xl"

/**
 * Los títulos del móvil como una fila que se desplaza de lado (Juan, 28-dic-2026), al estilo de App Store o Música: el título de la vista actual va en blanco y los demás, en gris,
 * a su derecha; tocar uno cambia de vista (o abre su página). Cuidados para el móvil:
 *  - solo se desplaza en horizontal (`overflow-y-hidden`) y NO fija `touch-action`: empezar el gesto sobre la fila no impide desplazar la página hacia abajo;
 *  - `overscroll-x-contain`: el rebote del borde no dispara el «atrás» del navegador ni mueve la página;
 *  - imanes (`snap-x snap-proximity`): cada título se asienta alineado al borde, sin quedar cortado a medias;
 *  - ocupa todo el ancho (sangra los 8 px de la cabecera) para que se vea que sigue a los lados, y el título activo se lleva al inicio sin tocar el scroll vertical;
 *  - objetivos táctiles de 44 px de alto (`min-h-11`) y espacio de 24 px (`gap-6`) entre títulos.
 * Con «reducir movimiento» el desplazamiento automático es instantáneo.
 */
export function TitleRail({ tab, onTab }: { tab: NavView; onTab: (v: NavView) => void }) {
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
    <nav aria-label="Secciones" className="-mx-2">
      <div ref={rail} className="no-scrollbar flex snap-x snap-proximity scroll-px-4 items-center gap-6 overflow-x-auto overflow-y-hidden overscroll-x-contain px-4">
        {NAV_VIEWS.map((v) => {
          const on = v.id === tab
          return (
            <button key={v.id} ref={on ? active : undefined} type="button" aria-current={on ? "page" : undefined} onClick={() => !on && onTab(v.id)} className={cn(TITLE, on ? "text-foreground" : "text-muted-foreground/60")}>
              {v.label}
            </button>
          )
        })}
        {PAGES.map((p) => (
          <Link key={p.href} href={p.href} className={cn(TITLE, "text-muted-foreground/60")}>
            {p.label}
          </Link>
        ))}
      </div>
    </nav>
  )
}
