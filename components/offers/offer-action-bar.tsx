"use client"

import type { ReactNode } from "react"
import { BookmarkIcon, LinkIcon } from "@/components/icons"
import { Button } from "@/components/ui/button"

/**
 * La barra fija de abajo del detalle de una oferta en el móvil (Juan, 29-dic-2026): guardar y enlace como íconos, y a su lado las vías de postular con textos cortos
 * («En LinkedIn», «Por correo») para que quepan en una sola línea. La usan el detalle del buscador y el de las ofertas guardadas.
 */
export function OfferActionBar({ saved, onSave, saveDisabled, onShare, children }: { saved?: boolean; onSave?: () => void; saveDisabled?: boolean; onShare?: () => void; children?: ReactNode }) {
  return (
    <>
      {onSave && (
        <Button variant="secondary" size="icon" className="shrink-0" aria-label={saved ? "Quitar de guardadas" : "Guardar oferta"} aria-pressed={saved} disabled={saveDisabled} onClick={onSave}>
          <BookmarkIcon className={saved ? "fill-current" : undefined} aria-hidden />
        </Button>
      )}
      {onShare && (
        <Button variant="secondary" size="icon" className="shrink-0" aria-label="Copiar o compartir el enlace de la oferta" onClick={onShare}>
          <LinkIcon aria-hidden />
        </Button>
      )}
      {children}
    </>
  )
}
