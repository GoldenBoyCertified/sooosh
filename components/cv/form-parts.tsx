"use client"

import { useState, type ReactNode } from "react"
import {
  Controller,
  get,
  useFieldArray,
  useFormContext,
  type ArrayPath,
  type Path,
} from "react-hook-form"
import { ChevronDownIcon, GripVerticalIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react"
import { Reorder, useDragControls } from "motion/react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { ChipsInput } from "@/components/common/chips-input"
import { FieldDescription } from "@/components/ui/field"
import { Textarea } from "@/components/ui/textarea"
import type { CVInput } from "./types"

type Name = Path<CVInput>

export function errorMessage(errors: object, name: string): string | undefined {
  return (get(errors, name) as { message?: string } | undefined)?.message
}

export function FieldShell({ label, error, htmlFor, children }: { label: string; error?: string; htmlFor?: string; children: ReactNode }) {
  return (
    <Field data-invalid={!!error}>
      <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
      {children}
      {error && <FieldError>{error}</FieldError>}
    </Field>
  )
}

export function TextField({ name, label, multiline, placeholder, rows = 4 }: { name: Name; label: string; multiline?: boolean; placeholder?: string; rows?: number }) {
  const { register, formState } = useFormContext<CVInput>()
  const error = errorMessage(formState.errors, name)
  return (
    <FieldShell label={label} error={error} htmlFor={name}>
      {multiline ? (
        <Textarea id={name} rows={rows} placeholder={placeholder} aria-invalid={!!error} {...register(name)} />
      ) : (
        <Input id={name} placeholder={placeholder} aria-invalid={!!error} {...register(name)} />
      )}
    </FieldShell>
  )
}

/** Lista de textos (bullets, detalles…) con agregar y quitar. */
export function StringList({ name, label, addLabel }: { name: Name; label: string; addLabel: string }) {
  const { control, formState } = useFormContext<CVInput>()
  const error = errorMessage(formState.errors, name)
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const items: string[] = Array.isArray(field.value) ? (field.value as string[]) : []
        const set = (next: string[]) => field.onChange(next)
        return (
          <FieldShell label={label} error={error}>
            <ul className="flex flex-col gap-2">
              {items.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <Textarea
                    rows={1}
                    className="field-sizing-content min-h-9"
                    value={item}
                    aria-label={`${label} ${i + 1}`}
                    onChange={(e) => set(items.map((v, j) => (j === i ? e.target.value : v)))}
                  />
                  <Button type="button" variant="ghost" size="icon" aria-label={`Quitar ${label.toLowerCase()} ${i + 1}`} onClick={() => set(items.filter((_, j) => j !== i))}>
                    <XIcon />
                  </Button>
                </li>
              ))}
            </ul>
            <Button id={name} type="button" variant="ghost" className="self-start text-muted-foreground" onClick={() => set([...items, ""])}>
              <PlusIcon data-icon="inline-start" /> {addLabel}
            </Button>
          </FieldShell>
        )
      }}
    />
  )
}

/** Lista separada por comas (skills, tecnologías). */
export function TagsField({ name, label, placeholder }: { name: Name; label: string; placeholder?: string }) {
  const { control, formState } = useFormContext<CVInput>()
  const error = errorMessage(formState.errors, name)
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => <TagsInput label={label} placeholder={placeholder} error={error} value={field.value as string[] | undefined} onChange={field.onChange} />}
    />
  )
}

function TagsInput({ label, placeholder, error, value, onChange }: { label: string; placeholder?: string; error?: string; value?: string[]; onChange: (v: string[]) => void }) {
  // Texto local: si recalculáramos desde el array, la coma y el espacio final se perderían al teclear.
  const parse = (t: string) => t.split(",").map((x) => x.trim()).filter(Boolean)
  const joined = (value ?? []).join(", ")
  const [text, setText] = useState(joined)
  const [seen, setSeen] = useState(joined)
  // Si el formulario cambia desde fuera (p. ej. «Llenar con tu CV»), el texto se actualiza; lo que la persona teclea no se pisa.
  if (joined !== seen) {
    setSeen(joined)
    if (parse(text).join("|") !== (value ?? []).join("|")) setText(joined)
  }
  return (
    <FieldShell label={`${label} (separados por comas)`} error={error}>
      <Input
        value={text}
        placeholder={placeholder}
        aria-label={label}
        onChange={(e) => {
          setText(e.target.value)
          onChange(parse(e.target.value))
        }}
      />
    </FieldShell>
  )
}

/** Lista de textos cortos como etiquetas quitables: se escribe y se pulsa Enter (o «+»). Para los titulares del encabezado. */
export function ChipsField({ name, label, hint, placeholder, max, maxLength }: { name: Name; label: string; hint: string; placeholder?: string; max: number; maxLength?: number }) {
  const { control, formState } = useFormContext<CVInput>()
  const error = errorMessage(formState.errors, name)
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <FieldShell label={label} error={error} htmlFor={name}>
          <ChipsInput id={name} value={(field.value as string[] | undefined) ?? []} onChange={field.onChange} max={max} maxLength={maxLength} placeholder={placeholder} listLabel={label} addLabel={`Añadir a ${label.toLowerCase()}`} />
          <FieldDescription>{hint}</FieldDescription>
        </FieldShell>
      )}
    />
  )
}

/** Sección plegable. */
export function Section({
  title,
  count,
  errors,
  open,
  onOpenChange,
  children,
}: {
  title: string
  count?: number
  errors?: number
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="rounded-xl border bg-card">
      <CollapsibleTrigger className="group flex min-h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-4 text-left font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        <span className="flex items-center gap-2">
          {title}
          {count !== undefined && <span className="text-xs font-normal text-muted-foreground">({count})</span>}
          {!!errors && <Badge variant="destructive">{errors} por revisar</Badge>}
        </span>
        <ChevronDownIcon className="size-4 transition-transform group-data-panel-open:rotate-180" aria-hidden />
      </CollapsibleTrigger>
      <CollapsibleContent keepMounted>
        <FieldGroup className="border-t p-4">{children}</FieldGroup>
      </CollapsibleContent>
    </Collapsible>
  )
}

/** Dada la lista de ids antes y después de arrastrar, qué entrada se movió y a dónde (o `null` si no cambió nada). */
export function findMove(before: string[], after: string[]): { from: number; to: number } | null {
  const to = after.findIndex((id, i) => id !== before[i])
  if (to < 0) return null
  const from = before.indexOf(after[to])
  return from < 0 ? null : { from, to }
}

/**
 * Una entrada que se puede ARRASTRAR para cambiar su orden (Juan, 4-dic-2026). Solo el asa (⋮⋮) inicia el arrastre, así los campos de texto siguen funcionando; con el teclado, las flechas ↑ ↓ en el asa
 * mueven la entrada. Usa `Reorder` de `motion` (ya aprobada en el proyecto; con «reducir movimiento» se respeta) y el `move` de react-hook-form.
 */
function SortableEntry({ field, index, total, itemLabel, onRemove, onMove, children }: { field: { id: string }; index: number; total: number; itemLabel: string; onRemove: () => void; onMove: (to: number) => void; children: ReactNode }) {
  const controls = useDragControls()
  return (
    <Reorder.Item as="div" value={field} dragListener={false} dragControls={controls} className="flex flex-col gap-3 rounded-lg border bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <button
            type="button"
            aria-label={`Mover ${itemLabel.toLowerCase()} ${index + 1} (arrastra o usa las flechas arriba y abajo)`}
            className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing pointer-coarse:size-11"
            onPointerDown={(e) => controls.start(e)}
            onKeyDown={(e) => {
              const to = e.key === "ArrowUp" ? index - 1 : e.key === "ArrowDown" ? index + 1 : -1
              if (to < 0 || to >= total) return
              e.preventDefault()
              onMove(to)
            }}
          >
            <GripVerticalIcon className="size-4" aria-hidden />
          </button>
          <span className="truncate">
            {itemLabel} {index + 1}
          </span>
        </span>
        <Button type="button" variant="ghost" onClick={onRemove} aria-label={`Quitar ${itemLabel.toLowerCase()} ${index + 1}`}>
          <Trash2Icon data-icon="inline-start" /> Quitar
        </Button>
      </div>
      {children}
    </Reorder.Item>
  )
}

/** Lista de entradas (experiencias, estudios…) con agregar y quitar; con `sortable`, también arrastrar para ordenar. */
export function EntryList({
  name,
  itemLabel,
  addLabel,
  emptyEntry,
  sortable = false,
  children,
}: {
  name: ArrayPath<CVInput>
  itemLabel: string
  addLabel: string
  emptyEntry: unknown
  /** las entradas se pueden mover (asa para arrastrar y flechas del teclado) */
  sortable?: boolean
  children: (index: number) => ReactNode
}) {
  const { control } = useFormContext<CVInput>()
  const { fields, append, remove, move } = useFieldArray({ control, name })
  return (
    <>
      {fields.length === 0 && (
        <Empty className="border">
          <EmptyHeader>
            <EmptyDescription>Nada por aquí todavía.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
      {sortable && fields.length > 0 && (
        <Reorder.Group
          as="div"
          axis="y"
          values={fields}
          className="flex flex-col gap-5"
          onReorder={(next) => {
            // Reorder entrega la lista ya ordenada: se busca la entrada movida y se aplica con `move` (conserva los datos y los errores de cada campo).
            const m = findMove(fields.map((f) => f.id), next.map((f) => f.id))
            if (m) move(m.from, m.to)
          }}
        >
          {fields.map((f, i) => (
            <SortableEntry key={f.id} field={f} index={i} total={fields.length} itemLabel={itemLabel} onRemove={() => remove(i)} onMove={(to) => move(i, to)}>
              {children(i)}
            </SortableEntry>
          ))}
        </Reorder.Group>
      )}
      {!sortable && fields.map((f, i) => (
        <div key={f.id} className="flex flex-col gap-3 rounded-lg border bg-background p-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">
              {itemLabel} {i + 1}
            </span>
            <Button type="button" variant="ghost" onClick={() => remove(i)} aria-label={`Quitar ${itemLabel.toLowerCase()} ${i + 1}`}>
              <Trash2Icon data-icon="inline-start" /> Quitar
            </Button>
          </div>
          {children(i)}
        </div>
      ))}
      <Button type="button" variant="outline" className="self-start" onClick={() => append(emptyEntry as never)}>
        <PlusIcon data-icon="inline-start" /> {addLabel}
      </Button>
    </>
  )
}
