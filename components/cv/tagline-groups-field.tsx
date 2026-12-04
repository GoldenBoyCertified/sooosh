"use client"

import { PlusIcon, Trash2Icon } from "lucide-react"
import { useFormContext, useWatch } from "react-hook-form"
import { ChipsInput } from "@/components/common/chips-input"
import { Button } from "@/components/ui/button"
import { FieldDescription } from "@/components/ui/field"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { FieldShell } from "./form-parts"
import type { CVInput } from "./types"

const MAX_GROUPS = 6

/**
 * Titulares en grupos (Juan, 3-dic-2026): la persona puede tener varios juegos de frases (por ejemplo uno para diseño y otro para producto) y marca con un círculo el que usa su CV. El grupo en uso
 * se copia siempre a `header.taglines`, que es lo que leen el PDF, el Word y la versión ATS; los demás quedan guardados en `header.taglineGroups` (y viajan en «Exportar JSON»).
 */
export function TaglineGroupsField() {
  const { setValue, control } = useFormContext<CVInput>()
  const [taglines, storedGroups, storedActive] = useWatch({ control, name: ["header.taglines", "header.taglineGroups", "header.taglineActive"] })
  // Un perfil de antes (sin grupos) se ve como un solo grupo con sus titulares.
  const groups: string[][] = storedGroups?.length ? (storedGroups as string[][]) : [(taglines as string[] | undefined) ?? []]
  const active = Math.min(storedActive ?? 0, groups.length - 1)

  function commit(next: string[][], nextActive: number) {
    setValue("header.taglineGroups", next, { shouldDirty: true })
    setValue("header.taglineActive", nextActive, { shouldDirty: true })
    setValue("header.taglines", next[nextActive] ?? [], { shouldDirty: true, shouldValidate: true })
  }

  return (
    <FieldShell label="Titulares">
      <RadioGroup value={String(active)} onValueChange={(v) => commit(groups, Number(v))} aria-label="Grupo de titulares que usa tu CV" className="gap-6">
        {groups.map((items, i) => (
          <div key={i} className="flex items-start gap-3">
            <RadioGroupItem value={String(i)} id={`tagline-group-${i}`} aria-label={`Usar el grupo ${i + 1}`} className="mt-3" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`tagline-group-${i}`} className="text-xs text-muted-foreground">
                  Grupo {i + 1}
                  {i === active ? " · en uso" : ""}
                </label>
                {groups.length > 1 && (
                  <Button type="button" variant="ghost" size="sm" className="text-muted-foreground" onClick={() => commit(groups.filter((_, j) => j !== i), i === active ? 0 : active > i ? active - 1 : active)}>
                    <Trash2Icon data-icon="inline-start" aria-hidden /> Quitar grupo
                  </Button>
                )}
              </div>
              <ChipsInput id={`tagline-chips-${i}`} value={items} onChange={(v) => commit(groups.map((g, j) => (j === i ? v : g)), active)} max={8} maxLength={80} placeholder="Ej.: Design Systems" listLabel={`Titulares del grupo ${i + 1}`} addLabel="Añadir titular" />
            </div>
          </div>
        ))}
      </RadioGroup>
      {groups.length < MAX_GROUPS && (
        <Button type="button" variant="outline" className="self-start" onClick={() => commit([...groups, []], active)}>
          <PlusIcon data-icon="inline-start" aria-hidden /> Agregar grupo
        </Button>
      )}
      <FieldDescription>Marca con el círculo el grupo que usa tu CV. Hasta 6 grupos de 8 frases.</FieldDescription>
    </FieldShell>
  )
}
