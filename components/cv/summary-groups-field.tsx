"use client"

import { useFormContext, useWatch } from "react-hook-form"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import { GroupPicker } from "./group-picker"
import { WordCount } from "./word-count"
import type { CVInput } from "./types"

/**
 * Resumen profesional con varias descripciones con nombre (Juan, 3-dic-2026): el mismo patrón que los titulares. El selector con ✓ dice cuál usa el CV (la que ves es la que se edita y la que sale); la elegida se
 * copia siempre a `summary`, que es lo que leen el PDF, el Word y la versión ATS. Todas viajan en `summaryGroups` (y en «Exportar JSON»).
 */
export function SummaryGroupsField() {
  const { setValue, control, formState } = useFormContext<CVInput>()
  const [summary, storedGroups, storedActive, storedNames] = useWatch({ control, name: ["summary", "summaryGroups", "summaryActive", "summaryGroupNames"] })
  // Un perfil de antes (sin grupos) se ve como una sola descripción.
  const groups: string[] = storedGroups?.length ? (storedGroups as string[]) : [(summary as string | undefined) ?? ""]
  const names: string[] = groups.map((_, i) => (storedNames as string[] | undefined)?.[i] ?? "")
  const active = Math.min(storedActive ?? 0, groups.length - 1)
  const error = (formState.errors.summary as { message?: string } | undefined)?.message

  function commit(next: string[], nextActive: number, nextNames: string[] = names) {
    setValue("summaryGroups", next, { shouldDirty: true })
    setValue("summaryActive", nextActive, { shouldDirty: true })
    setValue("summaryGroupNames", nextNames, { shouldDirty: true })
    setValue("summary", next[nextActive] ?? "", { shouldDirty: true, shouldValidate: true })
  }

  return (
    <Field data-invalid={!!error}>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor="summary">Resumen profesional</FieldLabel>
        <GroupPicker
          names={names}
          active={active}
          noun="Resumen"
          menuLabel="Descripciones del resumen"
          selectLabel="Descripción del resumen (la que usa tu CV)"
          onSelect={(i) => commit(groups, i)}
          onNew={() => commit([...groups, ""], groups.length, [...names, ""])}
          onRename={(n) => commit(groups, active, names.map((x, j) => (j === active ? n : x)))}
          onRemove={() => commit(groups.filter((_, j) => j !== active), 0, names.filter((_, j) => j !== active))}
        />
      </div>
      <Textarea id="summary" rows={4} aria-invalid={!!error} aria-describedby="summary-count" value={groups[active]} onChange={(e) => commit(groups.map((g, i) => (i === active ? e.target.value : g)), active)} />
      <WordCount id="summary-count" text={groups[active]} className="self-end" />
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}
