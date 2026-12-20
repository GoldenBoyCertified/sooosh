import { UserRoundCheckIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"

/** Marca de lo que agregó la persona (una oferta por enlace o una empresa que sigue). Solo el icono; el texto va para lectores de pantalla y al pasar el cursor. */
export function MineBadge() {
  return (
    <Badge variant="secondary" title="Agregado por ti">
      <UserRoundCheckIcon aria-hidden />
      <span className="sr-only">Agregado por ti</span>
    </Badge>
  )
}
