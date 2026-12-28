"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeftIcon } from "@/components/icons"
import { StickyHeader } from "@/components/common/sticky-header"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "cn"

/**
 * Los TRES anchos de página (Juan, 30-nov-2026; documentados en `docs/DESIGN-TOKENS.md`). Una pantalla elige UNO y la barra superior y el contenido salen del mismo contenedor, así que el botón de
 * volver y el contenido comparten el borde izquierdo POR CONSTRUCCIÓN. El ancho es el del CONTENIDO (el relleno lateral va en un contenedor de afuera: antes el ancho incluía el relleno y el
 * contenido medía ~48 px menos de lo que decía el nombre).
 * · `narrow` (560 px): tareas cortas y enfocadas (optimizar para ATS). **Es el mínimo: ninguna pantalla de página es más angosta** (416 se veía «en extremo delgado»).
 * · `medium` (672 px): listas (notificaciones, alertas, mis ofertas).
 * · `wide` (896 px): pantallas de dos columnas (ajustes).
 */
export const PAGE_WIDTH = { narrow: "max-w-140", medium: "max-w-2xl", wide: "max-w-4xl" } as const
/** Los mismos anchos en píxeles (para documentar y para la prueba del mínimo). */
export const PAGE_WIDTH_PX = { narrow: 560, medium: 672, wide: 896 } as const
/** Ancho mínimo de una pantalla de página: el de `narrow`. */
export const MIN_PAGE_WIDTH_PX = PAGE_WIDTH_PX.narrow
export type PageWidth = keyof typeof PAGE_WIDTH

/** `text`: palabras visibles junto a la flecha (p. ej. «Volver al inicio»); con él, el título pasa a ser solo para lectores de pantalla (el título grande de la pantalla ya lo dice). */
export type PageBack = ({ href: string } | { onClick: () => void }) & { label?: string; text?: string }

/**
 * Pantalla completa con la barra superior de «volver» (`StickyHeader`): flecha + título, y debajo el contenido, los dos con el mismo ancho. La flecha se corre a la izquierda lo que mide
 * el relleno del botón (`-ml-2.5`) para que el ÍCONO, no el fondo del botón, quede en el borde del contenido.
 */
export function PageShell({ width, title, back, children, className }: { width: PageWidth; title: string; back: PageBack; children: ReactNode; /** extras del contenido (p. ej. `gap-6`) */ className?: string }) {
  const label = back.label ?? "Volver"
  const icon = <ArrowLeftIcon aria-hidden />
  return (
    <div className="flex min-h-dvh w-full flex-col">
      <StickyHeader>
        <div className="px-4 py-3 sm:px-6">
          <div className={cn("mx-auto flex w-full items-center gap-1", PAGE_WIDTH[width])}>
            {back.text ? (
            // Botón con texto («Volver al inicio»): la flecha se corre -ml-2 (su relleno izquierdo) para que el ícono quede en el borde del contenido.
            "href" in back ? (
              <Link href={back.href} className={cn(buttonVariants({ variant: "ghost" }), "-ml-2 gap-1.5 pl-2")}>
                {icon}
                {back.text}
              </Link>
            ) : (
              <Button variant="ghost" className="-ml-2 gap-1.5 pl-2" onClick={back.onClick}>
                {icon}
                {back.text}
              </Button>
            )
          ) : "href" in back ? (
            <Link href={back.href} aria-label={label} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "-ml-2.5")}>
              {icon}
            </Link>
          ) : (
            <Button variant="ghost" size="icon" aria-label={label} className="-ml-2.5" onClick={back.onClick}>
              {icon}
            </Button>
          )}
          <h1 className={cn("px-1 text-sm font-medium", back.text && "sr-only")}>{title}</h1>
          </div>
        </div>
      </StickyHeader>
      <main className="flex w-full flex-1 flex-col px-4 pt-4 pb-12 sm:px-6">
        <div className={cn("mx-auto flex w-full flex-1 flex-col", PAGE_WIDTH[width], className)}>{children}</div>
      </main>
    </div>
  )
}
