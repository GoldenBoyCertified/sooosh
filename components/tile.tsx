import type { ReactNode } from "react"
import { cn } from "cn"

/**
 * LA tarjeta de las tres vistas del buscador (ofertas, guardados y fuentes). Fondo sólido gris y sin borde. Siempre las mismas seis filas y la misma altura
 * (docs/DESIGN-SYSTEM.md, «La tarjeta de lista»; Juan, 21-dic-2026): quién y fecha · título (dos líneas) · dónde · nivel y contrato · un dato y UNA marca · fuente.
 * Lo que no cabe aquí va en el detalle.
 */
export const TILE_GRID = "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
/** Para el enlace o botón que envuelve la tarjeta. */
export const TILE_TRIGGER = "group block h-full w-full cursor-pointer rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

export function Tile({ eyebrow, when, title, detail, meta, datum, mark, source, active }: { eyebrow?: string; /** fecha, corta («hace 2 días») */ when?: string | null; title: ReactNode; detail?: string; /** nivel y contrato */ meta?: string; datum?: string; mark?: ReactNode; /** de dónde viene */ source?: string; /** la que se ve en el panel de detalle (escritorio) */ active?: boolean }) {
  return (
    <div className={cn("flex h-full min-w-0 flex-col gap-1 rounded-2xl bg-muted p-3 transition-colors duration-150 group-hover:bg-accent", active && "bg-accent")}>
      <div className="flex h-4 items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">{eyebrow}</span>
        {when && <span className="shrink-0">{when}</span>}
      </div>
      <h3 className="line-clamp-2 min-h-10 text-sm leading-snug font-medium break-words">{title}</h3>
      <p className="h-4 truncate text-xs text-muted-foreground">{detail}</p>
      <p className="h-4 truncate text-xs text-muted-foreground">{meta}</p>
      <div className="mt-2 flex h-7 items-center justify-between gap-2">
        <span className="min-w-0 truncate text-sm">{datum}</span>
        <span className="flex shrink-0 items-center">{mark}</span>
      </div>
      <p className="h-4 truncate text-xs text-muted-foreground">{source}</p>
    </div>
  )
}
