import type { ComponentProps } from "react"
import { cn } from "cn"

/**
 * El panel grande de la app (p. ej. el detalle de una oferta en escritorio): capa `card` sobre la página, esquinas 2xl, sin borde ni sombra (docs/DESIGN-SYSTEM.md §3).
 * Lo que va dentro usa la capa `muted`. Es el ÚNICO contenedor de este tipo: no se vuelve a escribir `rounded-2xl bg-card`.
 */
export function Panel({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="panel" className={cn("rounded-2xl bg-card", className)} {...props} />
}
