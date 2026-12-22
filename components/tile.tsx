import type { ReactNode } from "react"
import { TileBadges, type TileBadge } from "@/components/magic/tile-badges"
import { cn } from "cn"

/**
 * LA tarjeta de las tres vistas del buscador (ofertas, guardados y fuentes). Fondo sólido gris y sin borde. Siempre las mismas seis filas y la misma altura
 * (docs/DESIGN-SYSTEM.md, «La tarjeta de lista»; Juan, 21-dic-2026): quién y fecha · título (dos líneas) · dónde · nivel y contrato · un dato y UNA marca · fuente.
 * Lo que no cabe aquí va en el detalle.
 */
export const TILE_GRID = "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
/** Para el enlace o botón que envuelve la tarjeta. */
export const TILE_TRIGGER = "group block h-full w-full cursor-pointer rounded-2xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

export function Tile({ eyebrow, when, title, detail, meta, datum, badges, source, active }: { eyebrow?: string; /** fecha, corta («hace 2 días»): abajo a la derecha, para dejar la esquina superior derecha a las marcas */ when?: string | null; title: ReactNode; detail?: string; /** nivel y contrato */ meta?: string; datum?: string; /** las marcas, siempre en la esquina superior derecha (hasta 3 y un «+N»; ver `TileBadges`) */ badges?: TileBadge[]; /** de dónde viene */ source?: string; /** la que se ve en el panel de detalle (escritorio) */ active?: boolean }) {
  return (
    <div className={cn("relative flex h-full min-w-0 flex-col gap-1 rounded-2xl bg-muted p-3 transition-colors duration-150 group-hover:bg-accent", active && "bg-accent")}>
      <TileBadges badges={badges ?? []} />
      <div className={cn("flex h-5 items-center text-xs text-muted-foreground", badges?.length && "pr-20")}>
        <span className="min-w-0 truncate">{eyebrow}</span>
      </div>
      <h3 className="line-clamp-2 min-h-10 max-sm:min-h-0 text-sm leading-snug font-medium break-words">{title}</h3>
      <p className="h-4 truncate text-xs text-muted-foreground max-sm:h-auto max-sm:empty:hidden">{detail}</p>
      <p className="h-4 truncate text-xs text-muted-foreground max-sm:h-auto max-sm:empty:hidden">{meta}</p>
      <p className="mt-2 h-7 truncate text-sm leading-7 max-sm:mt-1 max-sm:h-auto max-sm:empty:hidden">{datum}</p>
      <div className="flex h-4 items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">{source}</span>
        {when && <span className="shrink-0">{when}</span>}
      </div>
    </div>
  )
}
