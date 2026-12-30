"use client"

import { useState } from "react"
import { DetailPanel, type Selected } from "@/components/jobs/detail-panel"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"

/**
 * El detalle de una oferta en el móvil (Juan, 28-dic-2026): al tocar una tarjeta se abre en un panel inferior con TODO el detalle, sin salir de la lista (el mismo `DetailPanel` del escritorio).
 * Se arrastra hacia abajo para cerrar. Se recuerda la última oferta mientras el panel se cierra, para que no se vacíe a media animación.
 */
export function OfferDrawer({ selected, userCountry, onClose, hideSave = false }: { selected: Selected | null; userCountry?: string; onClose: () => void; /** en «Guardados» todo ya está guardado: la barra no lleva el botón de guardar */ hideSave?: boolean }) {
  const [last, setLast] = useState<Selected | null>(selected)
  if (selected && (last?.id !== selected.id || last.kind !== selected.kind)) setLast(selected)
  return (
    <Drawer open={!!selected} onOpenChange={(open) => !open && onClose()}>
      <DrawerContent className="bg-background!">
        <div aria-hidden className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
        <DrawerTitle className="sr-only">Detalle de la oferta</DrawerTitle>
        <DrawerDescription className="sr-only">Todo lo que sabemos de esta oferta, cómo postular y cuánto encaja tu CV.</DrawerDescription>
        <div className="flex min-h-0 flex-1 flex-col no-scrollbar overflow-y-auto overflow-x-hidden pt-4">
          <DetailPanel selected={selected ?? last} userCountry={userCountry} onClose={onClose} hideSave={hideSave} />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
