"use client"

import { useState } from "react"
import { EyeIcon } from "@/components/icons"
import { useFormContext, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { hasMinimumProfile } from "@/lib/cv/completeness"
import { cvSchema, type CV } from "@/lib/schemas/cv"
import { ResumePreviewStudio } from "./resume-preview-studio"

/**
 * «Ver y descargar»: aparece cuando «Your resume» tiene lo mínimo: el nombre y un cargo con su empresa (Juan, 4-dic-2026; antes pedía el 100 %). Abre primero la vista previa con el diseño de Ajustes; la descarga está dentro. Lee el formulario por su cuenta (como la
 * tarjeta de avance) para que solo este botón se vuelva a pintar al teclear. Usa lo que se ve en el formulario, guardado o no.
 */
export function ResumePreviewButton() {
  const { getValues } = useFormContext()
  const watched = useWatch() as unknown as Partial<CV>
  const [cv, setCv] = useState<CV | null>(null)
  if (!hasMinimumProfile(watched)) return null
  return (
    <>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          const parsed = cvSchema.safeParse(getValues())
          if (!parsed.success) return void toast.error("Revisa los campos marcados en rojo antes de ver tu CV.")
          setCv(parsed.data)
        }}
      >
        <EyeIcon data-icon="inline-start" aria-hidden /> Ver y descargar
      </Button>
      {cv && <ResumePreviewStudio cv={cv} onBack={() => setCv(null)} />}
    </>
  )
}
