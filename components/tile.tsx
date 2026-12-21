import type { ReactNode } from "react"
import { cn } from "cn"

/**
 * LA tarjeta de las tres vistas del buscador (ofertas, guardados y fuentes), Juan, 20-dic-2026. Fondo sólido gris y sin borde (Juan, 20-dic-2026). Siempre las mismas cuatro líneas y la misma
 * altura: quién · título (dos líneas) · dónde · un dato y como mucho una marca. Lo que no cabe aquí va en el detalle que se abre al tocarla.
 */
export const TILE_GRID = "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
/** Para el enlace o botón que envuelve la tarjeta. */
export const TILE_TRIGGER = "group block h-full w-full cursor-pointer rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

export function Tile({ eyebrow, title, detail, datum, mark, active }: { eyebrow?: string; title: ReactNode; detail?: string; datum?: string; mark?: ReactNode; /** la oferta que se ve en el panel de detalle (escritorio) */ active?: boolean }) {
  return (
    <div className={cn("flex h-full min-w-0 flex-col gap-1 rounded-2xl bg-muted p-3 transition-colors duration-150 group-hover:bg-accent", active && "bg-accent")}>
      <p className="h-4 truncate text-xs text-muted-foreground">{eyebrow}</p>
      <h3 className="line-clamp-2 min-h-10 text-sm leading-snug font-medium break-words">{title}</h3>
      <p className="h-4 truncate text-xs text-muted-foreground">{detail}</p>
      <div className="mt-auto flex h-7 items-end justify-between gap-2">
        <span className="min-w-0 truncate text-sm">{datum}</span>
        <span className="flex shrink-0 items-center">{mark}</span>
      </div>
    </div>
  )
}
