"use client"

import { forgetShared, sharedGet } from "@/lib/client/shared-get"
import { useEffect } from "react"
import { DEFAULT_DESIGN, type AtsDesign } from "@/lib/ats/design"
import { applyRemoteDesign, readStoredDesign, setDesignChangeListener } from "@/lib/ats/design-store"

const isDefault = (d: AtsDesign) => (Object.keys(DEFAULT_DESIGN) as (keyof AtsDesign)[]).every((k) => d[k] === DEFAULT_DESIGN[k])

/**
 * Guarda el diseño de los CV en la cuenta (Juan, 3-dic-2026): al abrir la app se lee el de la cuenta y se pone en este navegador (la cuenta manda); si la cuenta aún no tiene uno y este navegador sí, se sube el de aquí.
 * Cada cambio posterior se guarda en la cuenta con una pausa de 600 ms. Si la persona cambia algo antes de que llegue la respuesta de la cuenta, manda lo que acaba de elegir. Sin sesión (p. ej. en el inicio de sesión)
 * la petición da 401 y no pasa nada: el diseño sigue en este navegador. Lo que se guarda es solo el diseño, nunca datos del CV.
 */
export function DesignSync() {
  useEffect(() => {
    let dirty = false
    let timer: ReturnType<typeof setTimeout> | undefined
    let alive = true
    const save = () => {
      const s = readStoredDesign()
      forgetShared("/api/design")
      void fetch("/api/design", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) }).catch(() => {})
    }
    setDesignChangeListener(() => {
      dirty = true
      clearTimeout(timer)
      timer = setTimeout(save, 600)
    })
    void sharedGet<{ account?: { design: AtsDesign; paperAuto: boolean } | null }>("/api/design", { ttlMs: 10_000 })
      .then((r) => (r.ok ? r.data : null))
      .then((j: { account?: { design: AtsDesign; paperAuto: boolean } | null } | null) => {
        if (!alive || !j || dirty) return
        if (j.account) applyRemoteDesign(j.account.design, j.account.paperAuto)
        else {
          const s = readStoredDesign()
          if (!isDefault(s.design) || s.paperAuto) save()
        }
      })
      .catch(() => {})
    return () => {
      alive = false
      clearTimeout(timer)
      setDesignChangeListener(null)
    }
  }, [])
  return null
}
