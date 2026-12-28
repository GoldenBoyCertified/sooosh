"use client"

import { EllipsisIcon } from "@/components/icons"
import { useState } from "react"
import { CompactSelect } from "@/components/compact-select"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"

export const MAX_GROUPS = 6

/**
 * El selector de grupos del perfil (titulares, resumen…): un desplegable compacto con los nombres (solo con 2 o más grupos; el elegido lleva ✓ y es el que usa el CV) y un menú «⋯» con Nuevo, Renombrar y
 * Quitar. Una sola pieza para todos los campos con grupos (Juan, 3-dic-2026), así se ven y se comportan igual.
 */
export function GroupPicker({ names, active, noun, menuLabel, selectLabel, onSelect, onNew, onRename, onRemove }: {
  /** nombre de cada grupo (vacío = «{noun} N») */
  names: string[]
  active: number
  /** «Grupo» o «Resumen»: el nombre por defecto de un grupo sin nombre */
  noun: string
  menuLabel: string
  selectLabel: string
  onSelect: (i: number) => void
  onNew: () => void
  onRename: (name: string) => void
  onRemove: () => void
}) {
  const label = (i: number) => names[i].trim() || `${noun} ${i + 1}`
  const [renaming, setRenaming] = useState(false)
  const [draft, setDraft] = useState("")
  const save = () => (onRename(draft.trim()), setRenaming(false))
  return (
    <div className="flex items-center gap-2">
      {names.length > 1 && <CompactSelect label={selectLabel} options={names.map((_, i) => ({ value: String(i), label: label(i) }))} value={String(active)} onValueChange={(v) => onSelect(Number(v))} />}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" aria-label={menuLabel} />}>
          <EllipsisIcon />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {names.length < MAX_GROUPS && <DropdownMenuItem onClick={onNew}>Nuevo</DropdownMenuItem>}
          <DropdownMenuItem
            onClick={() => {
              setDraft(names[active])
              setRenaming(true)
            }}
          >
            Renombrar
          </DropdownMenuItem>
          {names.length > 1 && (
            <DropdownMenuItem variant="destructive" onClick={onRemove}>
              Quitar
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nombre</DialogTitle>
          </DialogHeader>
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={`${noun} ${active + 1}`} maxLength={40} aria-label="Nombre" onKeyDown={(e) => e.key === "Enter" && save()} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(false)}>
              Cancelar
            </Button>
            <Button onClick={save}>Guardar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
