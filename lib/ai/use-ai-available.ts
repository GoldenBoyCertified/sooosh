"use client"

import { sharedGet } from "@/lib/client/shared-get"
import { useEffect, useState } from "react"

/**
 * ¿Se puede leer un CV ahora? `null` mientras se comprueba (o si la comprobación misma falla: no se bloquea a nadie por un fallo de red);
 * `false` solo cuando el servidor dice que la IA no está disponible.
 */
export function useAiAvailable(): boolean | null {
  const [available, setAvailable] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    sharedGet<{ available?: unknown }>("/api/ai/status", { ttlMs: 30_000 })
      .then(({ ok, data: s }) => alive && setAvailable(ok && typeof s?.available === "boolean" ? s.available : null))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])
  return available
}
