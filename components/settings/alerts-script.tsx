"use client"

import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

const STEPS = [
  "En LinkedIn, crea alertas de empleo con envío por correo (frecuencia diaria).",
  "Opcional: pulsa la campana en el perfil de reclutadores y empresas para recibir sus publicaciones por correo.",
  "Sin Atajo: en LinkedIn, Compartir → Correo, envíatelo y ponle la etiqueta «Sooosh» en Gmail.",
  "Entra a script.google.com, crea un proyecto y pega el script.",
  "Pon tu clave del Atajo en la primera línea y guarda.",
  "Elige la función «instalar», pulsa «Ejecutar» y da permiso: revisa tu correo cada 15 minutos.",
]

/** Las alertas de LinkedIn que llegan a Gmail entran solas, con un script que corre en la cuenta de Google de la persona. */
export function AlertsScript() {
  const [busy, setBusy] = useState(false)
  const copy = async () => {
    setBusy(true)
    try {
      // Safari exige escribir en el portapapeles dentro del clic: se le entrega la promesa del texto.
      const text = fetch("/alertas-linkedin.txt").then(async (r) => new Blob([await r.text()], { type: "text/plain" }))
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })])
      toast.success("Script copiado")
    } catch {
      toast.error("No se pudo copiar. Ábrelo en /alertas-linkedin.txt")
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <ol className="flex list-decimal flex-col gap-2 pl-6 text-sm">
        {STEPS.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <Button variant="secondary" className="w-fit pointer-coarse:h-11" disabled={busy} onClick={() => void copy()}>
        {busy && <Spinner />}
        Copiar script
      </Button>
    </>
  )
}
