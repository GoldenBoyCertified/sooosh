"use client"

import { useEffect, useState } from "react"

/**
 * ¿Se puede leer un CV ahora? `null` mientras se comprueba (o si la comprobación misma falla: no se bloquea a nadie por un fallo de red);
 * `false` solo cuando el servidor dice que la IA no está disponible.
 */
export function useAiAvailable(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(null)
  useEffect(() => {
    const ctl = new AbortController()
    fetch("/api/ai/status", { signal: ctl.signal, cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((s: { available?: unknown } | null) => setAvailable(typeof s?.available === "boolean" ? s.available : null))
      .catch(() => {})
    return () => ctl.abort()
  }, [])
  return available
}
