"use client"

import { useEffect } from "react"
import { toast } from "sonner"

/** La versión con la que se construyó ESTA pestaña (el commit del despliegue; «dev» en local). */
const MINE = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev"
const EVERY_MS = 10 * 60_000
export const UPDATE_TOAST_ID = "app-update"

/**
 * Avisa cuando hay una versión nueva de la app (Juan, 28-dic-2026). Una app instalada en la pantalla de inicio puede quedarse abierta días con código viejo: se compara su versión con la
 * publicada al abrirla, al volver a ella (de otra app o de la pantalla bloqueada) y cada 10 minutos. El aviso sale ARRIBA, se queda hasta que la persona decide y «Actualizar» recarga
 * (el service worker no guarda la app en caché, así que la recarga trae todo nuevo). Solo en producción; sin conexión o sin sesión no pasa nada.
 */
export function UpdateToast() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || MINE === "dev") return
    let shown = false
    const check = async () => {
      if (shown || document.visibilityState !== "visible") return
      try {
        const res = await fetch("/api/version", { cache: "no-store" })
        if (!res.ok) return
        const { id } = (await res.json()) as { id?: string }
        if (!id || id === "dev" || id === MINE) return
        shown = true
        toast("Hay una versión nueva de Sooosh", {
          id: UPDATE_TOAST_ID,
          description: "Actualiza para ver los últimos cambios.",
          position: "top-center",
          duration: Infinity,
          action: { label: "Actualizar", onClick: () => window.location.reload() },
        })
      } catch {
        /* sin conexión: se vuelve a intentar luego */
      }
    }
    void check()
    const timer = window.setInterval(() => void check(), EVERY_MS)
    const onVisible = () => void check()
    document.addEventListener("visibilitychange", onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener("visibilitychange", onVisible)
    }
  }, [])
  return null
}
