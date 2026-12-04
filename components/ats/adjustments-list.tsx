"use client"

import { Switch } from "@/components/ui/switch"
import type { AdjustmentView } from "@/lib/ats/client"

/**
 * Los ajustes que la optimización propone para ESTE CV. Cada uno dice qué mejora, de dónde sale la regla y muestra un antes y un después reales. La persona acepta o rechaza cada uno; lo rechazado
 * queda como venía en el CV (la vista previa y la descarga lo respetan).
 */
export function AdjustmentsList({ items, skip, onToggle }: { items: AdjustmentView[]; skip: string[]; onToggle: (id: string, accepted: boolean) => void }) {
  return (
    <ul className="flex flex-col gap-6">
      {items.map((a) => {
        const accepted = !skip.includes(a.id)
        return (
          <li key={a.id} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-sm">{a.title}</span>
                <span className="text-xs text-muted-foreground">{a.improves}</span>
              </div>
              <Switch checked={accepted} onCheckedChange={(v) => onToggle(a.id, v)} aria-label={`${accepted ? "Rechazar" : "Aceptar"}: ${a.title}`} />
            </div>
            <div className="flex flex-col gap-1 rounded-lg bg-muted/40 p-2 text-xs">
              {a.before && <span className="break-words text-muted-foreground line-through">{a.before}</span>}
              {a.after && <span className="break-words">{a.after}</span>}
            </div>
            <span className="text-xs text-muted-foreground">Fuente: {a.source}</span>
          </li>
        )
      })}
    </ul>
  )
}
