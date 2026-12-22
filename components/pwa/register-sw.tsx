"use client"

import { useEffect } from "react"

/** Registra el service worker (página «Sin conexión» y notificaciones) apenas abre la app, no solo al activar los avisos. Solo en producción. */
export function RegisterSw() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => {})
  }, [])
  return null
}
