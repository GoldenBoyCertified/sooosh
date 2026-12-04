"use client"

import { useFormContext, useWatch } from "react-hook-form"
import { GroupPicker } from "./group-picker"
import { ChipsInput } from "@/components/common/chips-input"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import type { CVInput } from "./types"


/**
 * Titulares en grupos (Juan, 3-dic-2026), con UNA sola idea: el grupo que ves es el que edita y el que usa tu CV. Con un grupo se ve como siempre (campo y fichas, más un menú «⋯»); con dos o más aparece un
 * selector compacto con los nombres. El menú tiene «Nuevo grupo», «Renombrar» y «Quitar». El grupo elegido se copia siempre a `header.taglines`, que es lo que leen el PDF, el Word y la versión ATS; todos
 * viajan en `header.taglineGroups` (y en «Exportar JSON»).
 */
export function TaglineGroupsField() {
  const { setValue, control } = useFormContext<CVInput>()
  const [taglines, storedGroups, storedActive, storedNames] = useWatch({ control, name: ["header.taglines", "header.taglineGroups", "header.taglineActive", "header.taglineGroupNames"] })
  // Un perfil de antes (sin grupos) se ve como un solo grupo con sus titulares.
  const groups: string[][] = storedGroups?.length ? (storedGroups as string[][]) : [(taglines as string[] | undefined) ?? []]
  const names: string[] = groups.map((_, i) => (storedNames as string[] | undefined)?.[i] ?? "")
  const active = Math.min(storedActive ?? 0, groups.length - 1)
  const label = (i: number) => names[i].trim() || `Grupo ${i + 1}`

  function commit(next: string[][], nextActive: number, nextNames: string[] = names) {
    setValue("header.taglineGroups", next, { shouldDirty: true })
    setValue("header.taglineActive", nextActive, { shouldDirty: true })
    setValue("header.taglineGroupNames", nextNames, { shouldDirty: true })
    setValue("header.taglines", next[nextActive] ?? [], { shouldDirty: true, shouldValidate: true })
  }

  return (
    <Field>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor="header.taglines">Titulares</FieldLabel>
        <GroupPicker
          names={names}
          active={active}
          noun="Grupo"
          menuLabel="Grupos de titulares"
          selectLabel="Grupo de titulares (el que usa tu CV)"
          onSelect={(i) => commit(groups, i)}
          onNew={() => commit([...groups, []], groups.length, [...names, ""])}
          onRename={(n) => commit(groups, active, names.map((x, j) => (j === active ? n : x)))}
          onRemove={() => commit(groups.filter((_, j) => j !== active), 0, names.filter((_, j) => j !== active))}
        />
      </div>
      <ChipsInput
        id="header.taglines"
        value={groups[active]}
        onChange={(v) => commit(groups.map((g, i) => (i === active ? v : g)), active)}
        max={8}
        maxLength={80}
        placeholder="Ej.: Design Systems"
        listLabel={`Titulares de ${label(active)}`}
        addLabel="Añadir titular"
      />
      <FieldDescription>Frases que complementan tu título. Hasta 8.</FieldDescription>
    </Field>
  )
}
