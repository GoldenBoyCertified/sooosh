import type { AppIcon } from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { EFFECT_COLORS } from "@/lib/design-tokens"
import { cn } from "@/lib/utils"

/**
 * Las marcas de una tarjeta (Juan, 28-dic-2026, anatomía «C»): las marcas sin texto son insignias con nombre arriba del título (cerrada, fantasma, tuya, selección, nueva…);
 * las marcas con texto (el encaje, «87 %») van en la fila de abajo. Al pasar el cursor (o enfocar) se abre arriba de la tarjeta el detalle de TODAS. Las agregadas a mano
 * (por ti o por Sooosh) van en rosa pálido (tokens `curated-*`, excepción documentada de `components/magic/*`).
 */
export type TileBadge = {
  key: string
  label: string
  /** una frase que explica la marca (sale en el detalle) */
  detail?: string
  icon: AppIcon
  tone: "pink" | "red" | "accent" | "strong" | "danger" | "neutral"
  /** texto corto visible junto al ícono (p. ej. «85 %»); sin él, solo ícono */
  text?: string
}

const PINK = EFFECT_COLORS["curated-pink"]
const PINK_STYLE = { backgroundColor: `color-mix(in oklab, ${PINK} 14%, transparent)`, color: `color-mix(in oklab, ${PINK} 75%, var(--foreground))` }
const RED = EFFECT_COLORS["brand-red"]
const RED_TINT = `color-mix(in oklab, ${RED} 16%, transparent)`
const RED_STYLE = { backgroundColor: RED_TINT, color: RED }
/** El mismo rojo de «Nueva» pero sobre un fondo sólido (la insignia del total del título: no deja ver el texto que tiene detrás). */
export const RED_SOLID_STYLE = { backgroundColor: "var(--background)", backgroundImage: `linear-gradient(${RED_TINT}, ${RED_TINT})`, color: RED }
const TONE: Record<Exclude<TileBadge["tone"], "pink" | "red">, string> = {
  accent: "bg-primary/15 text-primary",
  strong: "bg-primary text-primary-foreground",
  danger: "bg-destructive/15 text-destructive",
  neutral: "bg-secondary text-secondary-foreground",
}
const toneOf = (b: TileBadge) => ({ className: b.tone === "pink" || b.tone === "red" ? undefined : TONE[b.tone], style: b.tone === "pink" ? PINK_STYLE : b.tone === "red" ? RED_STYLE : undefined })

/**
 * Las marcas «de estado» de una tarjeta (cerrada, fantasma, tuya, selección, nueva…), en la fila de ARRIBA del título (Juan, 28-dic-2026: el recuadro con ícono se cambió por
 * insignias con texto, que se entienden sin pasar el cursor). Se muestran las dos más importantes con su nombre; si hay más, un «+N» que, al pasar el cursor, abre el detalle
 * de todas. `kind` (Directorio, Empresa…) sale solo cuando no hay ninguna marca de estado.
 */
export function TileLead({ badges, kind, glyph: Glyph }: { badges: TileBadge[]; kind?: string; glyph?: AppIcon }) {
  const lead = badges.filter((b) => !b.text)
  const shown = lead.slice(0, 2)
  const rest = lead.length - shown.length
  if (shown.length === 0)
    return kind ? (
      <Badge variant="secondary" className="h-5 gap-1 bg-muted px-1.5 text-muted-foreground xl:bg-background">
        {Glyph && <Glyph aria-hidden className="size-3" />}
        {kind}
      </Badge>
    ) : null
  const more = rest > 0 && (
    <HoverCard>
      <HoverCardTrigger
        delay={150}
        render={
          <Badge variant="secondary" className="h-5 bg-muted px-1.5 text-muted-foreground xl:bg-background">
            +{rest}
            <span className="sr-only"> marcas más</span>
          </Badge>
        }
      />
      <HoverCardContent side="top" align="start" alignOffset={0} className="flex w-64 flex-col gap-2">
        {lead.map((b) => (
          <div key={b.key} className="flex flex-col">
            <span className="text-sm leading-snug font-medium">{b.label}</span>
            {b.detail && <span className="text-xs text-muted-foreground">{b.detail}</span>}
          </div>
        ))}
      </HoverCardContent>
    </HoverCard>
  )
  return (
    <>
      {shown.map((b) => {
        const t = toneOf(b)
        return (
          <Badge key={b.key} variant="secondary" className={cn("h-5 gap-1 px-1.5", t.className)} style={t.style} title={b.detail}>
            <b.icon aria-hidden className="size-3" />
            {b.label}
          </Badge>
        )
      })}
      {more}
    </>
  )
}

/** Las marcas con texto (el encaje): chicas, en la fila de abajo de la tarjeta. */
export function TileMetrics({ badges }: { badges: TileBadge[] }) {
  return (
    <>
      {badges
        .filter((b) => b.text)
        .map((b) => (
          <span key={b.key} className="flex items-center gap-1 text-foreground">
            <b.icon aria-hidden className="size-3" />
            <span>{b.text}</span>
            <span className="sr-only">{b.label}</span>
          </span>
        ))}
    </>
  )
}
