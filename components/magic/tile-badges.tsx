import type { AppIcon } from "@/components/icons"
import { Badge } from "@/components/ui/badge"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { EFFECT_COLORS } from "@/lib/design-tokens"
import { cn } from "@/lib/utils"

/**
 * Las marcas de una tarjeta (Juan, 28-dic-2026, anatomía «C»): la PRIMERA marca sin texto es el ícono del recuadro de la izquierda (cerrada, fantasma, tuya, selección, nueva…);
 * las marcas con texto (el encaje, «87 %») van en la fila de abajo. Al pasar el cursor (o enfocar) se abre arriba de la tarjeta el detalle de TODAS. Las agregadas a mano
 * (por ti o por Sooosh) van en rosa pálido (tokens `curated-*`, excepción documentada de `components/magic/*`).
 */
export type TileBadge = {
  key: string
  label: string
  /** una frase que explica la marca (sale en el detalle) */
  detail?: string
  icon: AppIcon
  tone: "pink" | "accent" | "strong" | "danger" | "neutral"
  /** texto corto visible junto al ícono (p. ej. «85 %»); sin él, solo ícono */
  text?: string
}

const PINK = EFFECT_COLORS["curated-pink"]
const PINK_STYLE = { backgroundColor: `color-mix(in oklab, ${PINK} 14%, transparent)`, color: `color-mix(in oklab, ${PINK} 75%, var(--foreground))` }
const TONE: Record<Exclude<TileBadge["tone"], "pink">, string> = {
  accent: "bg-primary/15 text-primary",
  strong: "bg-primary text-primary-foreground",
  danger: "bg-destructive/15 text-destructive",
  neutral: "bg-secondary text-secondary-foreground",
}
const toneOf = (b: TileBadge) => ({ className: b.tone === "pink" ? undefined : TONE[b.tone], style: b.tone === "pink" ? PINK_STYLE : undefined })

function Mark({ b }: { b: TileBadge }) {
  const t = toneOf(b)
  return (
    <Badge variant="secondary" className={cn("h-5 min-w-5 gap-1 px-1.5", t.className)} style={t.style}>
      <b.icon aria-hidden className="size-3" />
      {b.text ? <span>{b.text}</span> : <span className="sr-only">{b.label}</span>}
    </Badge>
  )
}

/**
 * El recuadro de la izquierda de la tarjeta: 40 px, radio concentrico (`rounded-md` = radio de la tarjeta `rounded-xl` − relleno `p-2`; ver docs/DESIGN-SYSTEM.md).
 * Muestra el ícono de la marca más importante (o el del tipo de tarjeta si no hay) y, al pasar el cursor, el detalle de todas las marcas.
 */
export function TileStatus({ glyph: Glyph, badges }: { glyph: AppIcon; badges: TileBadge[] }) {
  const status = badges.find((b) => !b.text)
  const Icon = status?.icon ?? Glyph
  const t = status ? toneOf(status) : { className: "bg-background text-muted-foreground", style: undefined }
  const box = (
    <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-md", t.className)} style={t.style}>
      <Icon aria-hidden className="size-5" />
      {status && <span className="sr-only">{status.label}</span>}
    </span>
  )
  if (badges.length === 0) return box
  return (
    <HoverCard>
      <HoverCardTrigger delay={150} render={box} />
      <HoverCardContent side="top" align="start" alignOffset={0} className="flex w-64 flex-col gap-2">
        {badges.map((b) => (
          <div key={b.key} className="flex items-start gap-2">
            <Mark b={{ ...b, text: undefined }} />
            <div className="flex min-w-0 flex-col">
              <span className="text-sm leading-snug font-medium">{b.text ? `${b.label} · ${b.text}` : b.label}</span>
              {b.detail && <span className="text-xs text-muted-foreground">{b.detail}</span>}
            </div>
          </div>
        ))}
      </HoverCardContent>
    </HoverCard>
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
