import { useSyncExternalStore } from "react"
import { DEFAULT_DESIGN, parseDesign, type AtsDesign } from "./design"

/**
 * El diseño de los CV que eligió la persona, guardado en este navegador (lo cambia en «Ajustes» y lo usan todas las pantallas que generan o descargan un CV: ATS, adaptado a una oferta, versión guardada).
 * Se manda en cada petición a `/api/ats`; el servidor valida cada campo y, si algo no es válido, usa el de siempre.
 */
export const DESIGN_KEY = "sooosh:diseno-cv:v1"
const EVENT = "sooosh:diseno-cv-cambio"
let cache: { raw: string | null; value: AtsDesign } = { raw: null, value: DEFAULT_DESIGN }

export function getDesign(): AtsDesign {
  if (typeof window === "undefined") return DEFAULT_DESIGN
  let raw: string | null = null
  try {
    raw = localStorage.getItem(DESIGN_KEY)
  } catch {
    return DEFAULT_DESIGN
  }
  if (raw === cache.raw) return cache.value
  let value = DEFAULT_DESIGN
  try {
    value = parseDesign(JSON.parse(raw ?? "null"))
  } catch {
    value = DEFAULT_DESIGN
  }
  cache = { raw, value }
  return value
}

export function setDesign(patch: Partial<AtsDesign>): boolean {
  try {
    localStorage.setItem(DESIGN_KEY, JSON.stringify(parseDesign({ ...getDesign(), ...patch })))
    window.dispatchEvent(new Event(EVENT))
    return true
  } catch {
    return false
  }
}

export function resetDesign() {
  try {
    localStorage.removeItem(DESIGN_KEY)
    window.dispatchEvent(new Event(EVENT))
  } catch {
    /* sin almacenamiento */
  }
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb)
  window.addEventListener("storage", cb)
  return () => {
    window.removeEventListener(EVENT, cb)
    window.removeEventListener("storage", cb)
  }
}

export function useAtsDesign(): AtsDesign {
  return useSyncExternalStore(subscribe, getDesign, () => DEFAULT_DESIGN)
}
