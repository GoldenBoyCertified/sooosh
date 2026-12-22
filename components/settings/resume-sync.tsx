"use client"

import { forgetShared, sharedGet } from "@/lib/client/shared-get"
import { useEffect } from "react"
import type { AccountResume } from "@/lib/profile/resume-shape"
import { applyRemoteResume, getResume, setResumeChangeListener } from "@/lib/profile/resume-store"

/**
 * Guarda el perfil de «Your resume» en la cuenta (Juan, 3-dic-2026), igual que `DesignSync` con el diseño: al abrir la app se lee el de la cuenta; si es más reciente que el de este navegador se trae, y si el de
 * este navegador es más reciente (o la cuenta no tiene ninguno) se sube. Cada guardado del formulario se sube con una pausa corta. Sin sesión la petición da 401 y el perfil sigue en este navegador.
 */
export function ResumeSync() {
  useEffect(() => {
    let alive = true
    let timer: ReturnType<typeof setTimeout> | undefined
    const push = () => {
      const local = getResume()
      forgetShared("/api/resume")
      if (local) void fetch("/api/resume", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(local), keepalive: JSON.stringify(local).length < 60_000 }).catch(() => {})
    }
    setResumeChangeListener(() => {
      clearTimeout(timer)
      timer = setTimeout(push, 600)
    })
    void sharedGet<{ account?: AccountResume | null }>("/api/resume", { ttlMs: 10_000 })
      .then((r) => (r.ok ? r.data : null))
      .then((j: { account?: AccountResume | null } | null) => {
        if (!alive || !j) return
        const local = getResume()
        if (j.account && (!local || j.account.updatedAt > local.updatedAt)) applyRemoteResume(j.account)
        else if (local && (!j.account || local.updatedAt > j.account.updatedAt)) push()
      })
      .catch(() => {})
    return () => {
      alive = false
      clearTimeout(timer)
      setResumeChangeListener(null)
    }
  }, [])
  return null
}
