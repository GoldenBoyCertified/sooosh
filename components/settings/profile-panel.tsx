"use client"

import { useCallback, useState, type ComponentProps } from "react"
import { OnboardingForm } from "@/components/auth/onboarding-form"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

const FORM_ID = "profile-form"

/** «Tu perfil» dentro de su hoja: el formulario y, pegado abajo, «Guardar cambios» (activo solo si hay cambios). Cerrar la hoja descarta lo no guardado. */
export function ProfilePanel({ form }: { form: Omit<ComponentProps<typeof OnboardingForm>, "formId" | "hideSubmit" | "onStatus" | "hint"> }) {
  const [status, setStatus] = useState({ dirty: false, pending: false })
  const onStatus = useCallback((s: { dirty: boolean; pending: boolean }) => setStatus(s), [])
  return (
    <>
      <OnboardingForm {...form} formId={FORM_ID} hideSubmit onStatus={onStatus} hint="Escribe un cargo y pulsa Enter. Hasta 10." />
      <div className="sticky bottom-0 flex items-center justify-between gap-2 bg-popover pt-2">
        <p className="min-w-0 truncate text-xs text-muted-foreground" role="status">
          {status.pending ? "Guardando…" : status.dirty ? "Cambios sin guardar" : "Sin cambios"}
        </p>
        <Button type="submit" form={FORM_ID} disabled={!status.dirty || status.pending}>
          {status.pending && <Spinner data-icon="inline-start" />}
          Guardar cambios
        </Button>
      </div>
    </>
  )
}
