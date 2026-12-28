"use client"

import { Button } from "@/components/ui/button"

/**
 * Atajos de filtro del móvil y la tableta (Juan, 28-dic-2026: «mobile sigue siendo terrible»): los dos filtros que más se usan al buscar trabajo (Remoto y Con salario; el resto está en el panel de filtros: menos botones, menos carga), a un toque y a la vista, sin abrir
 * el panel de filtros (que sigue siendo el sitio de todos). Van dentro de la lista (se van con el scroll: no gastan altura fija). Cada uno es un interruptor (`aria-pressed`).
 */
export type QuickFiltersProps = {
  mode: string
  withSalary: boolean
  onMode: (mode: string) => void
  onSalary: (on: boolean) => void
}

const MODES = [{ value: "remoto", label: "Remoto" }]

export function QuickFilters({ mode, withSalary, onMode, onSalary }: QuickFiltersProps) {
  return (
    <div role="group" aria-label="Filtros rápidos" className="flex flex-wrap gap-2 pb-2">
      {MODES.map((m) => (
        <Button key={m.value} type="button" size="sm" variant={mode === m.value ? "default" : "secondary"} aria-pressed={mode === m.value} className="pointer-coarse:h-11" onClick={() => onMode(mode === m.value ? "" : m.value)}>
          {m.label}
        </Button>
      ))}
      <Button type="button" size="sm" variant={withSalary ? "default" : "secondary"} aria-pressed={withSalary} className="pointer-coarse:h-11" onClick={() => onSalary(!withSalary)}>
        Con salario
      </Button>
    </div>
  )
}
