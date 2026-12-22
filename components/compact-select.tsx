"use client"

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { cn } from "cn"

export type CompactOption = { value: string; label: string }

/**
 * El desplegable compacto de la app: el `Select` de shadcn sin cambios, con la configuración del drawer de ajustes (tamaño por defecto, ancho fijo `w-36`, objetivos táctiles de 44 px y el menú
 * alineado al extremo). UN solo sitio para esa configuración: `SettingSelect` (filas de ajustes) y la tarjeta del CV (tipo de archivo a descargar) lo usan, así se ven iguales (Juan, 30-nov-2026).
 */
export function CompactSelect({ label, options, value, onValueChange, className }: { label: string; options: readonly CompactOption[]; value: string; onValueChange: (value: string) => void; className?: string }) {
  return (
    <Select items={options} value={value} onValueChange={(v) => v && v !== value && onValueChange(v)}>
      <SelectTrigger aria-label={label} className={cn("w-36 shrink-0 pointer-coarse:h-11!", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="end" className="w-auto max-w-80 min-w-(--anchor-width)">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="pointer-coarse:min-h-11">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
