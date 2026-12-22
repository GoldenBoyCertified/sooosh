"use client"

import { toast } from "sonner"
import { saveJobOffer, unsaveJobOffer } from "@/app/mis-ofertas/actions"
import { track } from "@/lib/events/consent"
import { toggleSaved } from "@/lib/profile/job-marks"

/** Guardar o quitar una oferta (marca local + copia en la cuenta). La usan el botón del detalle y el deslizar de la tarjeta, para que hagan EXACTAMENTE lo mismo. Devuelve el estado nuevo. */
export function saveAction(jobId: string, opts: { undo?: boolean } = {}): boolean {
  const now = toggleSaved(jobId)
  track("save", { jobId, saved: now })
  const send = (on: boolean) =>
    void (on ? saveJobOffer(jobId) : unsaveJobOffer(jobId)).then((r) => {
      if (typeof r === "object" && !r.ok && r.reason === "limit") toast.error("Llegaste al máximo de ofertas guardadas. Quita alguna en «Mis ofertas».")
    })
  send(now)
  const message = now ? "Guardada en «Mis ofertas»: vigilamos si sigue abierta" : "Quitada de tus guardadas"
  if (opts.undo) toast.success(message, { action: { label: "Deshacer", onClick: () => (toggleSaved(jobId), track("save", { jobId, saved: !now }), send(!now)) } })
  else toast.success(message)
  return now
}
