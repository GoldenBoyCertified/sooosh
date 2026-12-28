"use client"

import { ChevronDownIcon, EllipsisIcon, GripVerticalIcon, PlusIcon, Trash2Icon } from "@/components/icons"
import { Reorder, useDragControls } from "motion/react"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { useFieldArray, useFormContext, useWatch } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Collapse } from "@/components/motion/collapse"
import { Collapsible, CollapsibleTrigger } from "@/components/ui/collapsible"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty"
import { desiredOrder, groupsOf, newGroupId, orderByStart, planMoves } from "@/lib/cv/company-groups"
import type { CV } from "@/lib/schemas/cv"
import { DateField } from "./date-field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { errorMessage, FieldShell, StringList, TextField } from "./form-parts"
import type { CVInput } from "./types"

type Role = CV["experience"][number]
const range = (r?: Role) => [r?.startDate, r?.endDate].filter(Boolean).join(" – ")
const move_ = (list: string[], from: number, to: number) => {
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

/**
 * Experiencia por GRUPO DE CARGOS, en FILAS PLEGABLES (Juan, 4-dic-2026): cada grupo es una fila corta (asa, empresa, cargos, cantidad) que se abre para editar; dentro, cada cargo es otra fila plegable (con un solo cargo se
 * muestra directo). Las filas cerradas son bajitas, así arrastrarlas funciona bien y solo se ve lo que se está editando. Los datos siguen siendo una lista de puestos, cada uno con su PROPIA empresa, ubicación y descripción (en un grupo empresarial se puede pasar de una empresa a otra), y los de un mismo grupo
 * quedan SIEMPRE seguidos: así el ajuste «Cargos de una misma empresa» (Agrupados o Separados) de «Personalizar diseño» los respeta tal cual. Las empresas se ordenan arrastrando (asa ⋮⋮ o flechas ↑ ↓); los cargos
 * de cada empresa se acomodan del más reciente al más antiguo cuando una fecha queda decidida. La tarjeta de avance puede pedir abrir una fila (`resume-reveal`).
 */
export function CompanyExperienceFields() {
  const { control, getValues, setValue, clearErrors } = useFormContext<CVInput>()
  const { fields, append, insert, remove, move } = useFieldArray({ control, name: "experience" })
  const roles = (useWatch({ control, name: "experience" }) ?? []) as CV["experience"]
  const fieldIds = fields.map((f) => f.id)
  const groups = groupsOf(roles)
  // Qué filas están abiertas: ids de empresa y de cargo. Con una sola empresa, parte abierta.
  const [open, setOpen] = useState<Set<string>>(() => new Set(groups.length === 1 ? [groups[0].id] : []))
  const toggle = (key: string, on: boolean) => setOpen((s) => (on ? new Set(s).add(key) : new Set([...s].filter((k) => k !== key))))
  const pendingRole = useRef<number | null>(null)
  // Grupos que muestran el campo de descripción (los que ya traen una siempre lo muestran) y el que acaba de pedirse (recibe el foco).
  const [descOpen, setDescOpen] = useState<Set<string>>(() => new Set())
  const [focusDesc, setFocusDesc] = useState<string | null>(null)

  // Un cargo recién agregado se abre solo (su id de campo existe hasta el siguiente pintado).
  useEffect(() => {
    if (pendingRole.current === null) return
    const id = fields[pendingRole.current]?.id
    pendingRole.current = null
    if (id) setOpen((s) => new Set(s).add(id))
  }, [fields])

  // La tarjeta de avance pide abrir la fila donde está un campo pendiente.
  useEffect(() => {
    const onReveal = (e: Event) => {
      const m = String((e as CustomEvent<{ target: string }>).detail?.target ?? "").match(/^experience\.(\d+)\./)
      if (!m) return
      const i = Number(m[1])
      const g = groupsOf(getValues("experience") as CV["experience"]).find((x) => x.indexes.includes(i))
      setOpen((s) => {
        const next = new Set(s)
        if (g) next.add(g.id)
        if (fields[i]) next.add(fields[i].id)
        return next
      })
    }
    window.addEventListener("resume-reveal", onReveal)
    return () => window.removeEventListener("resume-reveal", onReveal)
  }, [fields, getValues])

  const setGroupField = (indexes: number[], key: "groupDescription" | "groupName", value: string) => indexes.forEach((i) => setValue(`experience.${i}.${key}`, value, { shouldDirty: true }))

  const applyOrder = (desired: string[]) => planMoves(fieldIds, desired).forEach((m) => move(m.from, m.to))
  const quiet = () => setTimeout(() => clearErrors("experience"), 0) // una fila nueva (vacía) no muestra errores hasta que se toque o se guarde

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

  function addCompany() {
    const id = newGroupId()
    append({ company: "", role: "", startDate: "", bullets: [], groupId: id } as never)
    setOpen((s) => new Set(s).add(id))
    quiet()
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
        <Reorder.Group as="div" axis="y" values={groups.map((g) => g.id)} className="flex flex-col gap-2" onReorder={(next) => applyOrder(desiredOrder(fieldIds, groups, next))}>
          {groups.map((g, gi) => {
            const first = roles[g.indexes[0]]
            return (
              <CompanyRow
                key={g.id}
                groupId={g.id}
                indexes={g.indexes}
                roles={roles}
                fieldIds={fieldIds}
                position={gi}
                total={groups.length}
                open={open}
                onToggle={toggle}
                onMove={(to) => applyOrder(desiredOrder(fieldIds, groups, move_(groups.map((x) => x.id), gi, to)))}
                descShown={descOpen.has(g.id) || !!first?.groupDescription?.trim()}
                autoFocusDesc={focusDesc === g.id}
                onGroupName={(v) => setGroupField(g.indexes, "groupName", v)}
                onDescription={(v) => {
                  setGroupField(g.indexes, "groupDescription", v)
                  setDescOpen((s) => (s.has(g.id) ? s : new Set(s).add(g.id))) // borrar todo el texto no hace desaparecer el campo mientras se edita
                }}
                onAddDescription={() => {
                  setDescOpen((s) => new Set(s).add(g.id))
                  setFocusDesc(g.id)
                  setOpen((s) => new Set(s).add(g.id))
                }}
                onRemove={() => remove(g.indexes)}
                onAddRole={() => {
                  insert(g.indexes[0], { company: first?.company ?? "", location: first?.location, groupId: g.id, groupName: first?.groupName, groupDescription: first?.groupDescription, role: "", startDate: "", bullets: [] } as never)
                  pendingRole.current = g.indexes[0]
                  setOpen((s) => new Set(s).add(g.id))
                  quiet()
                }}
                onRemoveRole={(i) => remove(i)}
                onDate={() => sortGroup(g.id)}
              />
            )
          })}
        </Reorder.Group>
      )}
      <Button type="button" variant="ghost" className="self-start text-muted-foreground" onClick={addCompany}>
        <PlusIcon data-icon="inline-start" /> Agregar empresa
      </Button>
    </>
  )
}

/** El asa de arrastre (⋮⋮): solo ella inicia el arrastre; con el teclado, ↑ ↓ mueven la fila. */
function Handle({ label, onStart, onMove, position, total }: { label: string; onStart: (e: React.PointerEvent) => void; onMove: (to: number) => void; position: number; total: number }) {
  return (
    <button
      type="button"
      aria-label={label}
      className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing pointer-coarse:size-11"
      onPointerDown={onStart}
      onKeyDown={(e) => {
        const to = e.key === "ArrowUp" ? position - 1 : e.key === "ArrowDown" ? position + 1 : -1
        if (to < 0 || to >= total) return
        e.preventDefault()
        onMove(to)
      }}
    >
      <GripVerticalIcon className="size-4" aria-hidden />
    </button>
  )
}

function Chevron() {
  return <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-out group-data-panel-open/row:rotate-180" aria-hidden />
}

function CompanyRow({ groupId, indexes, roles, fieldIds, position, total, open, onToggle, onMove, descShown, autoFocusDesc, onGroupName, onDescription, onAddDescription, onRemove, onAddRole, onRemoveRole, onDate }: {
  groupId: string
  indexes: number[]
  roles: CV["experience"]
  fieldIds: string[]
  position: number
  total: number
  open: Set<string>
  onToggle: (key: string, on: boolean) => void
  onMove: (to: number) => void
  onGroupName: (value: string) => void
  descShown: boolean
  autoFocusDesc: boolean
  onDescription: (value: string) => void
  onAddDescription: () => void
  onRemove: () => void
  onAddRole: () => void
  onRemoveRole: (index: number) => void
  onDate: () => void
}) {
  const controls = useDragControls()
  const { formState } = useFormContext<CVInput>()
  const first = roles[indexes[0]]
  const companyError = indexes.some((i) => errorMessage(formState.errors, `experience.${i}.company`))
  // Un grupo puede tener varias empresas (un grupo empresarial): el nombre de la fila las junta (sin repetir).
  const globalName = first?.groupName?.trim()
  const names = [...new Set(indexes.map((i) => roles[i]?.company?.trim()).filter(Boolean))]
  const name = globalName || (names.length ? names.join(" · ") : "Empresa sin nombre")
  const titles = indexes.map((i) => roles[i]?.role?.trim()).filter(Boolean).join(" · ")
  return (
    <Reorder.Item as="div" value={groupId} dragListener={false} dragControls={controls} className="rounded-lg bg-muted">
      <Collapsible open={open.has(groupId)} onOpenChange={(v) => onToggle(groupId, v)}>
        <div className="flex items-center gap-1 p-1.5">
          <Handle label={`Mover ${name} (arrastra o usa las flechas arriba y abajo)`} onStart={(e) => controls.start(e)} onMove={onMove} position={position} total={total} />
          <CollapsibleTrigger className="group/row flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className={`truncate text-sm font-medium ${companyError ? "text-destructive" : ""}`}>
                {name}
                {!globalName && first?.location?.trim() && <span className="font-normal text-muted-foreground"> · {first.location.trim()}</span>}
              </span>
              {titles && <span className="truncate text-xs text-muted-foreground">{titles}</span>}
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">{indexes.length} {indexes.length === 1 ? "cargo" : "cargos"}</span>
            <Chevron />
          </CollapsibleTrigger>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" className="shrink-0 text-muted-foreground" aria-label={`Opciones de ${name}`} />}>
              <EllipsisIcon />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={onAddRole}>Agregar cargo</DropdownMenuItem>
              <DropdownMenuItem onClick={onAddDescription}>{first?.groupDescription?.trim() ? "Editar descripción" : "Agregar descripción"}</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={onRemove}>
                Quitar empresa
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <Collapse open={open.has(groupId)}>
          <div className="flex flex-col gap-4 border-t p-3">
            {(indexes.length > 1 || !!globalName) && (
              <FieldShell label="Empresa global del grupo" htmlFor={`group-name-${groupId}`}>
                <Input id={`group-name-${groupId}`} value={first?.groupName ?? ""} placeholder="Ej.: el grupo empresarial al que pertenecen las empresas de estos cargos" maxLength={120} onChange={(e) => onGroupName(e.target.value)} />
              </FieldShell>
            )}
            {descShown && (
              <FieldShell label="Descripción del grupo" htmlFor={`group-description-${groupId}`}>
                <Textarea
                  id={`group-description-${groupId}`}
                  rows={2}
                  autoFocus={autoFocusDesc}
                  placeholder="Qué es la empresa que agrupa estos cargos o a qué se dedica"
                  value={first?.groupDescription ?? ""}
                  onChange={(e) => onDescription(e.target.value)}
                />
              </FieldShell>
            )}
            {indexes.length === 1 ? (
              <RoleFields index={indexes[0]} onDate={onDate} />
            ) : (
              <div className="flex flex-col gap-2">
                {indexes.map((i, k) => (
                  <RoleRow key={fieldIds[i] ?? i} fieldId={fieldIds[i] ?? String(i)} index={i} number={k + 1} role={roles[i]} open={open} onToggle={onToggle} onRemove={() => onRemoveRole(i)} onDate={onDate} />
                ))}
              </div>
            )}
            <Button type="button" variant="ghost" className="self-start text-muted-foreground" onClick={onAddRole}>
              <PlusIcon data-icon="inline-start" /> Agregar cargo
            </Button>
          </div>
        </Collapse>
      </Collapsible>
    </Reorder.Item>
  )
}

/** Un cargo dentro de una empresa con varios: fila plegable con su título y fechas. */
function RoleRow({ fieldId, index, number, role, open, onToggle, onRemove, onDate }: { fieldId: string; index: number; number: number; role?: Role; open: Set<string>; onToggle: (key: string, on: boolean) => void; onRemove: () => void; onDate: () => void }): ReactNode {
  const { formState } = useFormContext<CVInput>()
  const hasError = !!errorMessage(formState.errors, `experience.${index}.role`)
  return (
    <Collapsible open={open.has(fieldId)} onOpenChange={(v) => onToggle(fieldId, v)} className="rounded-md bg-background">
      <div className="flex items-center gap-1 pr-1">
        <CollapsibleTrigger className="group/row flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-md px-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <span className="flex min-w-0 flex-1 flex-col">
            <span className={`truncate text-sm ${hasError ? "text-destructive" : ""}`}>{role?.role?.trim() || `Cargo ${number} sin nombre`}</span>
            {role?.company?.trim() && <span className="truncate text-xs text-muted-foreground">{role.company.trim()}</span>}
          </span>
          {range(role) && <span className="shrink-0 text-xs text-muted-foreground">{range(role)}</span>}
          <Chevron />
        </CollapsibleTrigger>
        <Button type="button" variant="ghost" size="icon" className="shrink-0 text-muted-foreground" onClick={onRemove} aria-label={`Quitar el cargo ${number}`}>
          <Trash2Icon />
        </Button>
      </div>
      <Collapse open={open.has(fieldId)}>
        <div className="flex flex-col gap-4 border-t p-3">
          <RoleFields index={index} onDate={onDate} />
        </div>
      </Collapse>
    </Collapsible>
  )
}

/** Los campos de un cargo: título, empresa y ubicación, fechas (una sola fila), descripción y logros. Cada cargo trae su propia empresa. */
function RoleFields({ index, onDate }: { index: number; onDate: () => void }) {
  return (
    <>
      <TextField name={`experience.${index}.role`} label="Cargo" />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name={`experience.${index}.company`} label="Empresa" />
        <TextField name={`experience.${index}.location`} label="Ubicación" />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <DateField name={`experience.${index}.startDate`} label="Inicio" onCommit={onDate} />
        <DateField name={`experience.${index}.endDate`} label="Fin" allowCurrent onCommit={onDate} />
      </div>
      <TextField name={`experience.${index}.description`} label="Descripción de la empresa" multiline rows={2} placeholder="Opcional: a qué se dedica la empresa o el área" />
      <StringList name={`experience.${index}.bullets`} label="Logros y responsabilidades" addLabel="Agregar logro" />
    </>
  )
}
