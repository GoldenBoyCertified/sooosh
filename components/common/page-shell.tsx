"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowLeftIcon } from "lucide-react"
import { StickyHeader } from "@/components/common/sticky-header"
import { Button, buttonVariants } from "@/components/ui/button"
import { cn } from "cn"

/**
 * Los TRES anchos de página (Juan, 30-nov-2026). Una pantalla elige UNO y la barra superior y el contenido salen del mismo contenedor, así que el botón de volver
 * y el contenido comparten el borde izquierdo POR CONSTRUCCIÓN (nadie tiene que medir dónde empieza el contenido).
 * · `narrow` (416 px): tareas cortas y enfocadas (menú del CV, optimizar para ATS).
 * · `medium` (672 px): listas (notificaciones, alertas, mis ofertas).
 * · `wide` (896 px): pantallas de dos columnas (ajustes).
 */
export const PAGE_WIDTH = { narrow: "max-w-104", medium: "max-w-2xl", wide: "max-w-4xl" } as const
export type PageWidth = keyof typeof PAGE_WIDTH

export type PageBack = { href: string; label?: string } | { onClick: () => void; label?: string }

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
        <div className={cn("mx-auto flex w-full items-center gap-1 px-4 py-3 sm:px-6", PAGE_WIDTH[width])}>
          {"href" in back ? (
            <Link href={back.href} aria-label={label} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "-ml-2.5")}>
              {icon}
            </Link>
          ) : (
            <Button variant="ghost" size="icon" aria-label={label} className="-ml-2.5" onClick={back.onClick}>
              {icon}
            </Button>
          )}
          <h1 className="px-1 text-sm font-medium">{title}</h1>
        </div>
      </StickyHeader>
      <main className={cn("mx-auto flex w-full flex-1 flex-col px-4 pt-4 pb-12 sm:px-6", PAGE_WIDTH[width], className)}>{children}</main>
    </div>
  )
}
