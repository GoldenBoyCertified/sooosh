"use client"

import { EllipsisIcon } from "lucide-react"
import { useState } from "react"
import { useFormContext, useWatch } from "react-hook-form"
import { ChipsInput } from "@/components/common/chips-input"
import { CompactSelect } from "@/components/compact-select"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import type { CVInput } from "./types"

const MAX_GROUPS = 6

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
  const [renaming, setRenaming] = useState(false)
  const [draftName, setDraftName] = useState("")

  function commit(next: string[][], nextActive: number, nextNames: string[] = names) {
    setValue("header.taglineGroups", next, { shouldDirty: true })
    setValue("header.taglineActive", nextActive, { shouldDirty: true })
    setValue("header.taglineGroupNames", nextNames, { shouldDirty: true })
    setValue("header.taglines", next[nextActive] ?? [], { shouldDirty: true, shouldValidate: true })
  }

  return (
    <Field>
      <div className="flex items-center justify-between gap-2">
        <FieldLabel htmlFor="tagline-chips">Titulares</FieldLabel>
        <div className="flex items-center gap-2">
          {groups.length > 1 && <CompactSelect label="Grupo de titulares (el que usa tu CV)" options={groups.map((_, i) => ({ value: String(i), label: label(i) }))} value={String(active)} onValueChange={(v) => commit(groups, Number(v))} />}
          <DropdownMenu>
          <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label="Grupos de titulares" />}>
            <EllipsisIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {groups.length < MAX_GROUPS && <DropdownMenuItem onClick={() => commit([...groups, []], groups.length, [...names, ""])}>Nuevo grupo</DropdownMenuItem>}
            <DropdownMenuItem
              onClick={() => {
                setDraftName(names[active])
                setRenaming(true)
              }}
            >
              Renombrar
            </DropdownMenuItem>
            {groups.length > 1 && <DropdownMenuItem variant="destructive" onClick={() => commit(groups.filter((_, j) => j !== active), 0, names.filter((_, j) => j !== active))}>Quitar</DropdownMenuItem>}
          </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <ChipsInput
        id="tagline-chips"
        value={groups[active]}
        onChange={(v) => commit(groups.map((g, i) => (i === active ? v : g)), active)}
        max={8}
        maxLength={80}
        placeholder="Ej.: Design Systems"
        listLabel={`Titulares de ${label(active)}`}
        addLabel="Añadir titular"
      />
      <FieldDescription>Frases que complementan tu título. Hasta 8.</FieldDescription>
      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nombre del grupo</DialogTitle>
          </DialogHeader>
          <Input value={draftName} onChange={(e) => setDraftName(e.target.value)} placeholder={`Grupo ${active + 1}`} maxLength={40} aria-label="Nombre del grupo" onKeyDown={(e) => e.key === "Enter" && (commit(groups, active, names.map((n, j) => (j === active ? draftName.trim() : n))), setRenaming(false))} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                commit(groups, active, names.map((n, j) => (j === active ? draftName.trim() : n)))
                setRenaming(false)
              }}
            >
              Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Field>
  )
}
