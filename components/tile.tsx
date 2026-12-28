import type { ReactNode } from "react"
import { BriefcaseBusinessIcon, type AppIcon } from "@/components/icons"
import { TileMetrics, TileStatus, type TileBadge } from "@/components/magic/tile-badges"
import { Badge } from "@/components/ui/badge"
import { cn } from "cn"

/**
 * LA tarjeta de las tres vistas del buscador (ofertas, guardados y fuentes), anatomía «C» (Juan, 28-dic-2026; docs/DESIGN-SYSTEM.md, «La tarjeta de lista»).
 * Todo alineado a la izquierda (Juan, 28-dic-2026): título (hasta 2 líneas) · quién y dónde · etiquetas (modalidad, nivel, contrato, habilidades) · pie con el dato clave, la fecha y el encaje. A la izquierda, un recuadro con el ícono de la marca más
 * importante (cerrada, fantasma, tuya, selección, nueva) o, si no hay ninguna, el del tipo de tarjeta. Cada hueco toma el primer dato que exista y nunca muestra relleno.
 * Lo que no cabe aquí va en el detalle.
 */
export const TILE_GRID = "grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5"
/** Para el enlace o botón que envuelve la tarjeta (mismo radio que la tarjeta: `rounded-xl`). */
export const TILE_TRIGGER = "group block h-full w-full cursor-pointer rounded-xl text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"

export function Tile({ glyph = BriefcaseBusinessIcon, eyebrow, when, title, detail, chips, meta, datum, badges, active, reserveCorner }: {
  /** ícono del tipo de tarjeta (se usa si no hay ninguna marca) */
  glyph?: AppIcon
  /** quién (empresa, portal…) */
  eyebrow?: string
  /** fecha, corta («hace 2 días»): abajo, a la izquierda, tras el dato clave */
  when?: string | null
  title: ReactNode
  /** dónde: sigue a «quién» en la misma línea */
  detail?: string
  /** etiquetas de lo que es la oferta (modalidad, nivel, contrato, habilidades…): una línea; las que no caben se esconden */
  chips?: string[]
  /** una etiqueta más (estado, tipo…): va al final de las etiquetas */
  meta?: string
  /** el dato clave (salario…) */
  datum?: string
  badges?: TileBadge[]
  /** la que se ve en el detalle (escritorio) */
  active?: boolean
  /** deja libre la esquina de arriba a la derecha para un botón propio de la tarjeta (va fuera del enlace, encima) */
  reserveCorner?: boolean
}) {
  const who = [eyebrow, detail].filter(Boolean).join(" · ")
  const list = badges ?? []
  const tags = [...(chips ?? []), meta].filter((t): t is string => !!t)
  return (
    <div className={cn("relative flex h-full min-w-0 items-start gap-2 rounded-xl bg-muted p-2 transition-colors duration-150 group-hover:bg-accent", active && "bg-accent")}>
      <TileStatus glyph={glyph} badges={list} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h3 className={cn("line-clamp-2 text-sm leading-5 font-medium", reserveCorner && "pr-8")}>{title}</h3>
        {who && <p className="truncate text-xs leading-4 text-muted-foreground">{who}</p>}
        {tags.length > 0 && (
          <div className="flex h-5 flex-wrap gap-1 overflow-hidden">
            {tags.map((t) => (
              <Badge key={t} variant="secondary" className="bg-background font-normal text-muted-foreground">
                {t}
              </Badge>
            ))}
          </div>
        )}
        <div className="flex min-h-4 items-center gap-2 text-xs leading-4 text-muted-foreground">
          {datum && <span className="min-w-0 truncate text-foreground">{datum}</span>}
          {when && <span className="shrink-0">{when}</span>}
          <TileMetrics badges={list} />
        </div>
      </div>
    </div>
  )
}
