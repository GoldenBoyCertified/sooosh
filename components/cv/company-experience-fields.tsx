"use client"

import { GripVerticalIcon, PlusIcon, Trash2Icon } from "lucide-react"
import { Reorder, useDragControls } from "motion/react"
import { useFieldArray, useFormContext, useWatch } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"
import { desiredOrder, groupsOf, newGroupId, orderByStart, planMoves } from "@/lib/cv/company-groups"
import type { CV } from "@/lib/schemas/cv"
import { DateField } from "./date-field"
import { errorMessage, FieldShell, StringList, TextField } from "./form-parts"
import type { CVInput } from "./types"

/**
 * Experiencia por EMPRESA (Juan, 4-dic-2026): una tarjeta por empresa (nombre y ubicación una sola vez) con sus cargos adentro. Los datos siguen siendo una lista de puestos, cada uno con su empresa, y los de una
 * misma empresa quedan SIEMPRE seguidos: así el ajuste «Cargos de una misma empresa» (Agrupados o Separados) de «Personalizar diseño» los respeta tal cual, sin lógica nueva en el CV. Las empresas se ordenan arrastrándolas
 * (asa ⋮⋮ o flechas ↑ ↓); los cargos de cada empresa se acomodan del más reciente al más antiguo cuando una fecha queda decidida.
 */
export function CompanyExperienceFields() {
  const { control, setValue, getValues } = useFormContext<CVInput>()
  const { fields, append, insert, remove, move } = useFieldArray({ control, name: "experience" })
  const roles = (useWatch({ control, name: "experience" }) ?? []) as CV["experience"]
  const fieldIds = fields.map((f) => f.id)
  const groups = groupsOf(roles)

  const applyOrder = (desired: string[]) => planMoves(fieldIds, desired).forEach((m) => move(m.from, m.to))

  /** Deja los cargos de una empresa del más reciente al más antiguo (sin tocar las demás empresas). */
  function sortGroup(groupId: string) {
    const vals = getValues("experience") as CV["experience"]
    const g = groupsOf(vals).find((x) => x.id === groupId)
    if (!g || g.indexes.length < 2) return
    const order = orderByStart(vals, g.indexes)
    const desired = [...fieldIds]
    g.indexes.forEach((pos, k) => (desired[pos] = fieldIds[order[k]]))
    applyOrder(desired)
  }

  function setCompanyField(indexes: number[], key: "company" | "location", value: string) {
    indexes.forEach((i) => setValue(`experience.${i}.${key}`, value, { shouldDirty: true }))
  }

  return (
    <>
      {groups.length === 0 && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyDescription>Nada por aquí todavía.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {groups.length > 0 && (
        <Reorder.Group
          as="div"
          axis="y"
          values={groups.map((g) => g.id)}
          className="flex flex-col gap-5"
          onReorder={(next) => applyOrder(desiredOrder(fieldIds, groups, next))}
        >
          {groups.map((g, gi) => (
            <CompanyBlock
              key={g.id}
              groupId={g.id}
              indexes={g.indexes}
              roles={roles}
              position={gi}
              total={groups.length}
              onMove={(to) => applyOrder(desiredOrder(fieldIds, groups, move_(groups.map((x) => x.id), gi, to)))}
              onCompany={(key, v) => setCompanyField(g.indexes, key, v)}
              onRemove={() => remove(g.indexes)}
              onAddRole={() => insert(g.indexes[0], { company: roles[g.indexes[0]]?.company ?? "", location: roles[g.indexes[0]]?.location, groupId: g.id, role: "", startDate: "", bullets: [] } as never)}
              onRemoveRole={(i) => remove(i)}
              onDate={() => sortGroup(g.id)}
            />
          ))}
        </Reorder.Group>
      )}
      <Button type="button" variant="outline" className="self-start" onClick={() => append({ company: "", role: "", startDate: "", bullets: [], groupId: newGroupId() } as never)}>
        <PlusIcon data-icon="inline-start" /> Agregar empresa
      </Button>
    </>
  )
}

const move_ = (list: string[], from: number, to: number) => {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

function CompanyBlock({ groupId, indexes, roles, position, total, onMove, onCompany, onRemove, onAddRole, onRemoveRole, onDate }: {
  groupId: string
  indexes: number[]
  roles: CV["experience"]
  position: number
  total: number
  onMove: (to: number) => void
  onCompany: (key: "company" | "location", value: string) => void
  onRemove: () => void
  onAddRole: () => void
  onRemoveRole: (index: number) => void
  onDate: () => void
}) {
  const controls = useDragControls()
  const { formState } = useFormContext<CVInput>()
  const first = indexes[0]
  const companyError = errorMessage(formState.errors, `experience.${first}.company`)
  return (
    <Reorder.Item as="div" value={groupId} dragListener={false} dragControls={controls} className="flex flex-col gap-4 rounded-lg border bg-background p-3">
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-label={`Mover la empresa ${position + 1} (arrastra o usa las flechas arriba y abajo)`}
          className="mt-6 flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing pointer-coarse:size-11"
          onPointerDown={(e) => controls.start(e)}
          onKeyDown={(e) => {
            const to = e.key === "ArrowUp" ? position - 1 : e.key === "ArrowDown" ? position + 1 : -1
            if (to < 0 || to >= total) return
            e.preventDefault()
            onMove(to)
          }}
        >
          <GripVerticalIcon className="size-4" aria-hidden />
        </button>
        <div className="grid min-w-0 flex-1 gap-4 sm:grid-cols-2">
          <FieldShell label="Empresa" error={companyError} htmlFor={`company-${groupId}`}>
            <Input id={`company-${groupId}`} value={roles[first]?.company ?? ""} aria-invalid={!!companyError} onChange={(e) => onCompany("company", e.target.value)} />
          </FieldShell>
          <FieldShell label="Ubicación" htmlFor={`company-location-${groupId}`}>
            <Input id={`company-location-${groupId}`} value={roles[first]?.location ?? ""} onChange={(e) => onCompany("location", e.target.value)} />
          </FieldShell>
        </div>
        <Button type="button" variant="ghost" size="icon" className="mt-6 shrink-0 text-muted-foreground" onClick={onRemove} aria-label={`Quitar la empresa ${roles[first]?.company || position + 1} con sus cargos`}>
          <Trash2Icon />
        </Button>
      </div>
      {indexes.map((i, k) => (
        <div key={i} className="flex flex-col gap-4">
          <Separator />
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <TextField name={`experience.${i}.role`} label={indexes.length > 1 ? `Cargo ${k + 1}` : "Cargo"} />
            </div>
            {indexes.length > 1 && (
              <Button type="button" variant="ghost" size="icon" className="shrink-0 text-muted-foreground" onClick={() => onRemoveRole(i)} aria-label={`Quitar el cargo ${k + 1}`}>
                <Trash2Icon />
              </Button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <DateField name={`experience.${i}.startDate`} label="Inicio" onCommit={onDate} />
            <DateField name={`experience.${i}.endDate`} label="Fin" allowCurrent onCommit={onDate} />
          </div>
          <StringList name={`experience.${i}.bullets`} label="Logros y responsabilidades" addLabel="Agregar bullet" />
        </div>
      ))}
      <Button type="button" variant="ghost" className="self-start text-muted-foreground" onClick={onAddRole}>
        <PlusIcon data-icon="inline-start" /> Agregar cargo
      </Button>
    </Reorder.Item>
  )
}
