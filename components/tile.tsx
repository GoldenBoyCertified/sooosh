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
export const TILE_GRID = "grid gap-0 xl:grid-cols-4 xl:gap-2 2xl:grid-cols-5"
/** Para el enlace o botón que envuelve la tarjeta (mismo radio que la tarjeta: `rounded-xl`). */
export const TILE_TRIGGER = "group block h-full w-full cursor-pointer rounded-lg text-left outline-none xl:rounded-xl focus-visible:ring-3 focus-visible:ring-ring/50"

export function Tile({ glyph, kind, eyebrow, when, title, summary, detail, highlights, chips, meta, datum, badges, active, reserveCorner }: {
  /** tipo de tarjeta («Directorio», «Empresa»…) con su ícono: sale solo si no hay ninguna marca de estado */
  kind?: string
  glyph?: AppIcon
  /** quién (empresa, portal…) */
  eyebrow?: string
  /** fecha ya formateada («02 Oct, 2026», «Hoy»): insignia arriba del título */
  when?: string | null
  title: ReactNode
  /** hasta dos líneas de lo que dice la oferta del puesto, entre el título y las insignias */
  summary?: string
  /** dónde: va como primera insignia */
  detail?: string
  /** datos que se destacan en su insignia (salario…): van primero, con el color de acento */
  highlights?: string[]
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
  const list = badges ?? []
  const strong = (highlights ?? []).filter(Boolean)
  const tags = [detail, ...(chips ?? []), meta].filter((t): t is string => !!t).slice(0, 7)
  // Todas las insignias van juntas, abajo del título (Juan, 28-dic-2026): estado, fecha y etiquetas en una misma fila. La fecha sale siempre.
  const dateBadge = when ? when.charAt(0).toUpperCase() + when.slice(1) : null
  const hasRow = list.some((b) => !b.text) || !!kind || !!dateBadge || tags.length > 0 || strong.length > 0
  return (
    // Móvil y tableta: sin fondo ni relleno, solo una línea divisora casi invisible (Juan, 28-dic-2026). Escritorio (`xl`): la tarjeta con fondo de siempre.
    <div className={cn("relative flex h-full min-w-0 flex-col gap-2 border-b border-foreground/5 py-4 transition-colors duration-150 xl:gap-1 xl:rounded-xl xl:border-0 xl:bg-muted xl:p-3 xl:group-hover:bg-accent", active && "xl:bg-accent")}>
      {eyebrow && <p className="truncate text-sm leading-5 font-medium text-muted-foreground xl:text-xs xl:leading-4">{eyebrow}</p>}
      <h3 className={cn("line-clamp-2 text-xl leading-snug font-semibold xl:text-sm xl:leading-5 xl:font-medium", reserveCorner && "pr-8")}>{title}</h3>
      {summary && <p className="line-clamp-2 text-sm leading-snug text-muted-foreground xl:text-xs">{summary}</p>}
      {hasRow && (
        <div className="flex flex-wrap items-center gap-1.5 xl:gap-1">
          <TileLead badges={list} kind={kind} glyph={glyph} />
          {dateBadge && (
            <Badge variant="secondary" className="h-5 gap-1 bg-muted px-1.5 text-muted-foreground xl:bg-background">
              <CalendarIcon aria-hidden className="size-3" />
              {dateBadge}
            </Badge>
          )}
          {strong.map((t) => (
            <Badge key={t} variant="secondary" className="max-w-full bg-primary/15 px-1.5 font-medium text-primary">
              <span className="truncate">{t}</span>
            </Badge>
          ))}
          {tags.map((t) => (
            <Badge key={t} variant="secondary" className="max-w-full bg-muted font-normal text-muted-foreground xl:bg-background">
              <span className="truncate">{t}</span>
            </Badge>
          ))}
        </div>
      )}
      {(datum || list.some((b) => b.text)) && (
        <div className="flex min-h-4 items-center gap-2 text-sm leading-4 text-muted-foreground xl:text-xs">
          {datum && <span className="min-w-0 truncate text-foreground">{datum}</span>}
          <TileMetrics badges={list} />
        </div>
      )}
    </div>
  )
}
