"use client"

import { useState, type ReactNode } from "react"
import type { Selected } from "@/components/jobs/detail-panel"
import { OfferDrawer } from "@/components/jobs/offer-drawer"

/**
 * Abrir una oferta en el drawer del detalle desde CUALQUIER lista (Juan, 29-dic-2026: «sin importar el tab»). Devuelve `open` para el `onSelect` de las tarjetas y el `drawer` para
 * pintar una sola vez en la pantalla. Una lista nueva que muestre ofertas usa esto en vez de enlazar a otra página.
 */
export function useOfferDrawer(userCountry?: string): { open: (s: Selected) => void; drawer: ReactNode } {
  const [selected, setSelected] = useState<Selected | null>(null)
  return { open: setSelected, drawer: <OfferDrawer selected={selected} userCountry={userCountry} onClose={() => setSelected(null)} /> }
}
