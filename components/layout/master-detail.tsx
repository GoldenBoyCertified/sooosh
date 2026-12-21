import type { ReactNode } from "react"
import { Panel } from "@/components/layout/panel"
import { FLOATING_CLEARANCE } from "@/lib/layout"

/**
 * Escritorio: la lista a la izquierda (3 de 11 columnas) y el detalle a la derecha (8), con el mismo esquema en Ofertas, Guardados y Fuentes (docs/DESIGN-SYSTEM.md §4).
 * La lista se desplaza sin barra y llega hasta el borde (el aire de arriba y de abajo es relleno interno, y abajo deja sitio al buscador anclado); el detalle es el `Panel`.
 */
export const MASTER_GRID = "grid min-h-0 flex-1 grid-cols-11 gap-2 px-2"
export const MASTER_LIST = `no-scrollbar col-span-3 flex min-h-0 flex-col gap-6 overflow-y-auto pt-2 ${FLOATING_CLEARANCE}`

export function MasterDetail({ list, detail, label }: { list: ReactNode; detail: ReactNode; /** nombre del panel para lectores de pantalla */ label: string }) {
  return (
    <div className={MASTER_GRID}>
      <div className={MASTER_LIST}>{list}</div>
      <Panel aria-label={label} role="region" className="no-scrollbar col-span-8 my-2 min-h-0 overflow-y-auto">
        {detail}
      </Panel>
    </div>
  )
}
