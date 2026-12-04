"use client"

import { useEffect, useRef, useState } from "react"
import type { UseFormReturn } from "react-hook-form"
import { saveResume } from "@/lib/profile/resume-store"
import { cvSchema, type CV } from "@/lib/schemas/cv"
import type { CVInput } from "./types"

export type SaveStatus = "idle" | "saved" | "pending" | "saving" | "invalid"
export const AUTOSAVE_MS = 1500

/** Lo que se guarda: solo un perfil válido (el servidor no acepta uno incompleto). Si no lo es, se espera a que la persona lo arregle. */
export function validProfile(values: unknown): CV | null {
  const parsed = cvSchema.safeParse(values)
  return parsed.success ? parsed.data : null
}

/**
 * Guardado automático de «Your resume» (Juan, 4-dic-2026): unos segundos después de cada cambio se guarda en este navegador y, por `ResumeSync`, en la cuenta, si el formulario es válido. Si no lo es, queda «Sin guardar»
 * hasta que se corrija (el botón «Guardar cambios» sigue y muestra los errores). Al salir de la pantalla con algo pendiente se guarda de inmediato. No reinicia el formulario (no se pierde el foco ni el orden de las filas).
 * Devuelve el estado para mostrarlo («Guardado», «Guardando…», «Sin guardar») y `markSaved` para el botón.
 */
export function useResumeAutosave(form: UseFormReturn<CVInput, unknown, CV>, startsSaved: boolean): { status: SaveStatus; markSaved: () => void } {
  const [status, setStatus] = useState<SaveStatus>(startsSaved ? "saved" : "idle")
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pending = useRef(false)

  useEffect(() => {
    const flush = () => {
      clearTimeout(timer.current)
      if (!pending.current) return
      const cv = validProfile(form.getValues())
      if (!cv) return void setStatus("invalid")
      setStatus("saving")
      if (saveResume(cv)) {
        pending.current = false
        setStatus("saved")
      } else setStatus("pending")
    }
    const sub = form.watch(() => {
      pending.current = true
      setStatus("pending")
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, AUTOSAVE_MS)
    })
    const onHide = () => {
      if (!pending.current) return
      const cv = validProfile(form.getValues())
      if (cv) saveResume(cv)
    }
    window.addEventListener("pagehide", onHide)
    return () => {
      sub.unsubscribe()
      window.removeEventListener("pagehide", onHide)
      clearTimeout(timer.current)
      onHide() // al salir de la pantalla con algo pendiente, se guarda de inmediato
    }
  }, [form])

  return {
    status,
    markSaved: () => {
      pending.current = false
      clearTimeout(timer.current)
      setStatus("saved")
    },
  }
}
