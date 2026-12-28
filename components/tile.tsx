import type { ReactNode } from "react"
import { type AppIcon } from "@/components/icons"
import { TileLead, TileMetrics, type TileBadge } from "@/components/magic/tile-badges"
import { CalendarIcon } from "@/components/icons"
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

export function Tile({ glyph, kind, eyebrow, when, title, detail, chips, meta, datum, badges, active, reserveCorner }: {
  /** tipo de tarjeta («Directorio», «Empresa»…) con su ícono: sale solo si no hay ninguna marca de estado */
  kind?: string
  glyph?: AppIcon
  /** quién (empresa, portal…) */
  eyebrow?: string
  /** fecha ya formateada («02 Oct, 2026», «Hoy»): insignia arriba del título */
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
  // «Nueva» ya dice que es de las últimas 48 horas: repetir «Hoy» al lado es ruido.
  const dateBadge = list.some((b) => b.key === "new") || !when ? null : when.charAt(0).toUpperCase() + when.slice(1)
  const hasTop = list.some((b) => !b.text) || !!kind || !!dateBadge
  return (
    <div className={cn("relative flex h-full min-w-0 flex-col gap-1 rounded-xl bg-muted p-3 transition-colors duration-150 group-hover:bg-accent", active && "bg-accent")}>
      {hasTop && (
        <div className={cn("flex flex-wrap items-center gap-1", reserveCorner && "pr-8")}>
          <TileLead badges={list} kind={kind} glyph={glyph} />
          {dateBadge && (
            <Badge variant="secondary" className="h-5 gap-1 bg-background px-1.5 text-muted-foreground">
              <CalendarIcon aria-hidden className="size-3" />
              {dateBadge}
            </Badge>
          )}
        </div>
      )}
      <h3 className={cn("line-clamp-2 text-sm leading-5 font-medium", !hasTop && reserveCorner && "pr-8")}>{title}</h3>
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
      {(datum || list.some((b) => b.text)) && (
        <div className="flex min-h-4 items-center gap-2 text-xs leading-4 text-muted-foreground">
          {datum && <span className="min-w-0 truncate text-foreground">{datum}</span>}
          <TileMetrics badges={list} />
        </div>
      )}
    </div>
  )
}
