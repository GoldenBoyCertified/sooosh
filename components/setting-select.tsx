"use client"

import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field"
import { CompactSelect } from "@/components/compact-select"

/**
 * Un ajuste de elección en una fila: a la izquierda el nombre y la explicación de la opción elegida; a la derecha un `Select` compacto de
 * ancho fijo (así todos quedan alineados). El desplegable es `CompactSelect` (el `Select` de shadcn sin cambios); aquí solo va la composición de la fila.
 */
export type SettingOption = { value: string; label: string; hint?: string }

export function SettingSelect({ label, options, value, onValueChange }: { label: string; options: readonly SettingOption[]; value: string; onValueChange: (value: string) => void }) {
  const current = options.find((o) => o.value === value) ?? options[0]
  return (
    <Field orientation="horizontal" className="items-start justify-between gap-4">
      <FieldContent className="min-w-0 flex-1">
        <FieldLabel className="font-normal">{label}</FieldLabel>
        {current.hint && <FieldDescription className="text-xs">{current.hint}</FieldDescription>}
      </FieldContent>
      <CompactSelect label={label} options={options} value={current.value} onValueChange={onValueChange} />
    </Field>
  )
}
