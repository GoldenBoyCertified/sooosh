"use client"

import { PlusIcon, Trash2Icon } from "lucide-react"
import { useState } from "react"
import { useFormContext, useWatch } from "react-hook-form"
import { Chips } from "@/components/common/chips-input"
import { CompactSelect } from "@/components/compact-select"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { FieldDescription } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { FieldShell } from "./form-parts"
import type { CVInput } from "./types"

const MAX_GROUPS = 6
const MAX_PER_GROUP = 8

/**
 * Titulares en grupos con nombre (Juan, 3-dic-2026). Un solo campo para escribir y un selector que dice A QUÉ grupo va lo que escribes; debajo, los grupos como filas simples: un círculo (el que
 * marcas es el que usa tu CV), el nombre editable y sus frases. El grupo en uso se copia siempre a `header.taglines`, que es lo que leen el PDF, el Word y la versión ATS; todos viajan en
 * `header.taglineGroups` (y en «Exportar JSON»).
 */
export function TaglineGroupsField() {
  const { setValue, control } = useFormContext<CVInput>()
  const [taglines, storedGroups, storedActive, storedNames] = useWatch({ control, name: ["header.taglines", "header.taglineGroups", "header.taglineActive", "header.taglineGroupNames"] })
  // Un perfil de antes (sin grupos) se ve como un solo grupo con sus titulares.
  const groups: string[][] = storedGroups?.length ? (storedGroups as string[][]) : [(taglines as string[] | undefined) ?? []]
  const names: string[] = groups.map((_, i) => (storedNames as string[] | undefined)?.[i] ?? "")
  const active = Math.min(storedActive ?? 0, groups.length - 1)
  const [targetRaw, setTarget] = useState(0)
  const target = Math.min(targetRaw, groups.length - 1)
  const [draft, setDraft] = useState("")
  const label = (i: number) => names[i].trim() || `Grupo ${i + 1}`

  function commit(next: string[][], nextActive: number, nextNames: string[] = names) {
    setValue("header.taglineGroups", next, { shouldDirty: true })
    setValue("header.taglineActive", nextActive, { shouldDirty: true })
    setValue("header.taglineGroupNames", nextNames, { shouldDirty: true })
    setValue("header.taglines", next[nextActive] ?? [], { shouldDirty: true, shouldValidate: true })
  }
  function add() {
    const clean = draft.trim().replace(/\s+/g, " ")
    setDraft("")
    const items = groups[target]
    if (!clean || items.length >= MAX_PER_GROUP || items.some((v) => v.toLowerCase() === clean.toLowerCase())) return
    commit(groups.map((g, i) => (i === target ? [...g, clean] : g)), active)
  }
  function remove(i: number) {
    commit(groups.filter((_, j) => j !== i), i === active ? 0 : active > i ? active - 1 : active, names.filter((_, j) => j !== i))
    setTarget(0)
  }

  const full = groups[target].length >= MAX_PER_GROUP
  return (
    <FieldShell label="Titulares">
      <div className="flex gap-2">
        <Input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              add()
            }
          }}
          placeholder="Ej.: Design Systems"
          maxLength={80}
          disabled={full}
          aria-label="Nuevo titular"
        />
        {groups.length > 1 && <CompactSelect label="Grupo al que se agrega" options={groups.map((_, i) => ({ value: String(i), label: label(i) }))} value={String(target)} onValueChange={(v) => setTarget(Number(v))} />}
        <Button type="button" variant="outline" size="icon" onClick={add} disabled={!draft.trim() || full} aria-label="Añadir titular">
          <PlusIcon />
        </Button>
      </div>
      <RadioGroup value={String(active)} onValueChange={(v) => commit(groups, Number(v))} aria-label="Grupo de titulares que usa tu CV" className="gap-4">
        {groups.map((items, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <RadioGroupItem value={String(i)} aria-label={`Usar ${label(i)}`} />
              <Input
                value={names[i]}
                onChange={(e) => commit(groups, active, names.map((n, j) => (j === i ? e.target.value : n)))}
                placeholder={`Grupo ${i + 1}`}
                maxLength={40}
                aria-label={`Nombre del grupo ${i + 1}`}
                className="h-8 min-w-0 flex-1 border-transparent bg-transparent px-2 shadow-none"
              />
              {i === active && <Badge variant="secondary">En uso</Badge>}
              {groups.length > 1 && (
                <Button type="button" variant="ghost" size="icon-xs" className="text-muted-foreground" onClick={() => remove(i)} aria-label={`Quitar ${label(i)}`}>
                  <Trash2Icon />
                </Button>
              )}
            </div>
            <div className="pl-6">
              {items.length ? <Chips items={items.map((v) => ({ value: v, label: v }))} onRemove={(v) => commit(groups.map((g, j) => (j === i ? g.filter((x) => x !== v) : g)), active)} label={`Titulares de ${label(i)}`} /> : <p className="text-xs text-muted-foreground">Sin titulares todavía.</p>}
            </div>
          </div>
        ))}
      </RadioGroup>
      {groups.length < MAX_GROUPS && (
        <Button
          type="button"
          variant="ghost"
          className="self-start text-muted-foreground"
          onClick={() => {
            commit([...groups, []], active, [...names, ""])
            setTarget(groups.length)
          }}
        >
          <PlusIcon data-icon="inline-start" aria-hidden /> Nuevo grupo
        </Button>
      )}
      <FieldDescription>Escribe, elige el grupo y pulsa Enter. El círculo marca el que usa tu CV.</FieldDescription>
    </FieldShell>
  )
}
