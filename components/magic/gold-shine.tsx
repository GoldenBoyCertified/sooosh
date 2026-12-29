import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

/**
 * Texto dorado con brillo que pasa solo (Juan, 29-dic-2026: «solo texto, sin subrayado, ligeramente gold, con efecto shiny automático»), para el aviso «N nuevas desde tu última visita».
 * Usa la utilidad `shimmer` de shadcn (con «reducir movimiento» no anima). Colores: tokens `gold` y `gold-shine` de docs/DESIGN-TOKENS.md.
 */
export const GOLD = "oklch(0.8 0.1 85)"
export const GOLD_SHINE = "oklch(0.95 0.07 90)"

export function GoldShine({ className, style, ...props }: ComponentProps<"span">) {
  return <span className={cn("shimmer shimmer-duration-2500", className)} style={{ color: GOLD, "--shimmer-color": GOLD_SHINE, ...style } as React.CSSProperties} {...props} />
}
