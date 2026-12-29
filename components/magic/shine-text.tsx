import type { ComponentProps } from "react"
import { cn } from "@/lib/utils"

/**
 * Texto blanco con un brillo que pasa solo (Juan, 29-dic-2026), para el aviso «N nuevas desde tu última visita». Usa la utilidad `shimmer` de shadcn con colores del tema: base
 * `foreground` al 70 % y el brillo en `foreground` pleno. Con «reducir movimiento» no se anima.
 */
export function ShineText({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn("shimmer shimmer-color-foreground shimmer-duration-2500 text-foreground/70", className)} {...props} />
}
