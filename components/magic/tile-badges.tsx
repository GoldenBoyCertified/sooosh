import type { LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { EFFECT_COLORS } from "@/lib/design-tokens"
import { cn } from "@/lib/utils"

/**
 * Las marcas de una tarjeta (Juan, 21-dic-2026): SIEMPRE en la esquina superior derecha, en fila, con fondo de color y sin borde. Se ven hasta 3; si hay más, un «+N»;
 * al pasar el cursor (o enfocar) se abre arriba de la tarjeta el detalle de TODAS. Las agregadas a mano (por ti o por Sooosh) van en rosa pálido (tokens `curated-*`,
 * excepción documentada de `components/magic/*`). Solo ícono: lo que dice cada una está en el detalle y en el texto para lectores de pantalla.
 */
export type TileBadge = {
  key: string
  label: string
  /** una frase que explica la marca (sale en el detalle) */
  detail?: string
  icon: LucideIcon
  tone: "pink" | "accent" | "strong" | "danger" | "neutral"
  /** texto corto visible junto al ícono (p. ej. «85 %»); sin él, solo ícono */
  text?: string
}

export const MAX_VISIBLE_BADGES = 3
const PINK = EFFECT_COLORS["curated-pink"]
const PINK_STYLE = { backgroundColor: `color-mix(in oklab, ${PINK} 14%, transparent)`, color: `color-mix(in oklab, ${PINK} 75%, var(--foreground))` }
const TONE: Record<Exclude<TileBadge["tone"], "pink">, string> = {
  accent: "bg-primary/15 text-primary",
  strong: "bg-primary text-primary-foreground",
  danger: "bg-destructive/15 text-destructive",
  neutral: "bg-secondary text-secondary-foreground",
}

function Mark({ b }: { b: TileBadge }) {
  return (
    <Badge variant="secondary" className={cn("h-5 min-w-5 gap-1 px-1.5", b.tone !== "pink" && TONE[b.tone])} style={b.tone === "pink" ? PINK_STYLE : undefined}>
      <b.icon aria-hidden className="size-3" />
      {b.text ? <span>{b.text}</span> : <span className="sr-only">{b.label}</span>}
    </Badge>
  )
}

export function TileBadges({ badges }: { badges: TileBadge[] }) {
  if (badges.length === 0) return null
  const shown = badges.slice(0, MAX_VISIBLE_BADGES)
  const rest = badges.length - shown.length
  return (
    <HoverCard>
      <HoverCardTrigger delay={150} render={<span className="absolute top-2 right-2 z-10 flex items-center gap-1" />}>
        {shown.map((b) => (
          <Mark key={b.key} b={b} />
        ))}
        {rest > 0 && (
          <Badge variant="secondary" className="h-5 min-w-5 bg-muted-foreground/20 px-1.5 text-muted-foreground">
            +{rest}
            <span className="sr-only"> marcas más</span>
          </Badge>
        )}
      </HoverCardTrigger>
      <HoverCardContent side="top" align="end" alignOffset={0} className="flex w-64 flex-col gap-2">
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
