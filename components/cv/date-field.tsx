"use client"

import { CalendarIcon } from "@/components/icons"
import { es } from "date-fns/locale"
import { useState } from "react"
import { Controller, useFormContext, type Path } from "react-hook-form"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { parseParts } from "@/lib/ats/dates"
import { FieldDescription } from "@/components/ui/field"
import { errorMessage, FieldShell } from "./form-parts"
import type { CVInput } from "./types"

/** Lo que se guarda al elegir en el calendario: «08/2025» (mes y año, el formato del CV) o «2017» (solo año). */
export function formatPicked(d: Date, precision: "month" | "year"): string {
  return precision === "year" ? String(d.getFullYear()) : `${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`
}

/** ¿La fecha trae solo el año («2021»)? Entonces el CV no puede escribirla como «MM/AAAA»: falta el mes (no se inventa). */
export function isYearOnly(raw: string | undefined): boolean {
  const p = raw?.trim() ? parseParts(raw) : null
  return !!p && p.month === null
}

/** El mes que abre el calendario: el de la fecha escrita (si se entiende) o el actual. */
export function monthToOpen(raw: string | undefined): Date {
  const p = raw ? parseParts(raw) : null
  return p ? new Date(p.year, (p.month ?? 1) - 1, 1) : new Date()
}

/**
 * Fecha con calendario (Juan, 4-dic-2026): el campo de texto de siempre (se puede escribir «Mar 2021», «2021-03», «Actual»…) con un botón que abre el `Calendar` de shadcn con listas de mes y año.
 * Al elegir se guarda «MM/AAAA» (o solo el año en estudios); lo que ya estaba escrito no se cambia hasta que se elige otra fecha. Con `allowCurrent` el calendario ofrece «Actual» (fecha de fin abierta).
 * `onCommit` avisa cuando la fecha queda decidida (al elegir o al salir del campo), para reordenar los cargos de una empresa.
 */
export function DateField({ name, label, precision = "month", allowCurrent = false, onCommit }: { name: Path<CVInput>; label: string; precision?: "month" | "year"; allowCurrent?: boolean; onCommit?: () => void }) {
  const { control, formState } = useFormContext<CVInput>()
  const error = errorMessage(formState.errors, name)
  const [open, setOpen] = useState(false)
  const thisYear = new Date().getFullYear()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const value = (field.value as string | undefined) ?? ""
        const pick = (text: string) => {
          field.onChange(text)
          setOpen(false)
          onCommit?.()
        }
        return (
          <FieldShell label={label} error={error} htmlFor={name}>
            <InputGroup>
              <InputGroupInput
                id={name}
                value={value}
                aria-invalid={!!error}
                onChange={(e) => field.onChange(e.target.value)}
                onBlur={() => {
                  field.onBlur()
                  onCommit?.()
                }}
              />
              <InputGroupAddon align="inline-end">
                <Popover open={open} onOpenChange={setOpen}>
                  <PopoverTrigger render={<InputGroupButton variant="ghost" size="icon-xs" aria-label={`Elegir ${label.toLowerCase()} en el calendario`} />}>
                    <CalendarIcon aria-hidden />
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-auto gap-0 p-0">
                    <Calendar
                      mode="single"
                      locale={es}
                      captionLayout="dropdown"
                      startMonth={new Date(1960, 0)}
                      endMonth={new Date(thisYear + 5, 11)}
                      defaultMonth={monthToOpen(value)}
                      selected={undefined}
                      onSelect={(d) => d && pick(formatPicked(d, precision))}
                    />
                    {allowCurrent && (
                      <div className="border-t p-2">
                        <Button type="button" variant="ghost" className="w-full" onClick={() => pick("Actual")}>
                          Actual
                        </Button>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              </InputGroupAddon>
            </InputGroup>
            {precision === "month" && isYearOnly(value) && <FieldDescription>Solo trae el año: elige el mes en el calendario para que salga como MM/AAAA.</FieldDescription>}
          </FieldShell>
        )
      }}
    />
  )
}
