"use client"

import { Controller, useFormContext, useWatch, type Path } from "react-hook-form"
import { CompactSelect } from "@/components/compact-select"
import { Field, FieldLabel } from "@/components/ui/field"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AVAILABILITY_UI } from "@/lib/cv/availability"
import { DateField } from "./date-field"
import { TextField } from "./form-parts"
import type { CVInput } from "./types"

type Name = Path<CVInput>

/** Varias opciones a la vez (modalidad, horario, contrato): botones de alternancia de shadcn; los que van seleccionados se ven pulsados. */
function ChoiceGroup({ name, label, options }: { name: Name; label: string; options: readonly { value: string; label: string }[] }) {
  const { control } = useFormContext<CVInput>()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field>
          <FieldLabel>{label}</FieldLabel>
          <ToggleGroup multiple variant="outline" size="lg" spacing={2} aria-label={label} className="max-w-full flex-wrap" value={Array.isArray(field.value) ? (field.value as string[]) : []} onValueChange={(v) => field.onChange(v)}>
            {options.map((o) => (
              <ToggleGroupItem key={o.value} value={o.value} className="pointer-coarse:h-11">
                {o.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </Field>
      )}
    />
  )
}

function SwitchRow({ name, label, description }: { name: Name; label: string; description: string }) {
  const { control } = useFormContext<CVInput>()
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-col gap-0">
            <FieldLabel htmlFor={name}>{label}</FieldLabel>
            <p className="text-xs text-muted-foreground">{description}</p>
          </div>
          <Switch id={name} checked={field.value === true} onCheckedChange={(v) => field.onChange(v)} />
        </div>
      )}
    />
  )
}

/** Sección «Disponibilidad» de «Your resume» (Juan, 5-dic-2026). Todo es opcional: el CV imprime solo lo que se elija. */
export function AvailabilityFields() {
  const { control } = useFormContext<CVInput>()
  const start = useWatch({ control, name: "availability.start" })
  return (
    <>
      <Controller
        control={control}
        name="availability.hidden"
        render={({ field }) => (
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0">
              <FieldLabel htmlFor="availability.hidden">Mostrar en el CV</FieldLabel>
              <p className="text-xs text-muted-foreground">Apágalo para ocultarla sin borrar lo elegido.</p>
            </div>
            <Switch id="availability.hidden" checked={field.value !== true} onCheckedChange={(v) => field.onChange(v ? undefined : true)} />
          </div>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={control}
          name="availability.start"
          render={({ field }) => (
            <Field>
              <FieldLabel>Inicio</FieldLabel>
              <CompactSelect label="Inicio" options={AVAILABILITY_UI.start} value={field.value ?? "none"} onValueChange={(v) => field.onChange(v === "none" ? undefined : v)} />
            </Field>
          )}
        />
        {start === "date" && <DateField name="availability.startDate" label="Disponible desde" />}
      </div>
      <ChoiceGroup name="availability.modality" label="Modalidad" options={AVAILABILITY_UI.modality} />
      <ChoiceGroup name="availability.schedule" label="Horario" options={AVAILABILITY_UI.schedule} />
      <ChoiceGroup name="availability.contract" label="Tipo de contrato" options={AVAILABILITY_UI.contract} />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField name="availability.timezone" label="Zona horaria" placeholder="UTC-5" />
        <TextField name="availability.workAuth" label="Autorización de trabajo" placeholder="Ej.: autorizado para trabajar en Colombia" />
      </div>
      <SwitchRow name="availability.relocation" label="Disponible para reubicarme" description="Aparece como «Reubicación: sí»." />
      <SwitchRow name="availability.travel" label="Disponible para viajar" description="Aparece como «Viajes: sí»." />
    </>
  )
}
