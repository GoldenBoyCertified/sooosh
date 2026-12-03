import { useSyncExternalStore } from "react"
import { DEFAULT_DESIGN, paperForCountry, parseDesign, type AtsDesign } from "./design"

/**
 * El diseño de los CV que eligió la persona, guardado en este navegador (lo cambia en «Ajustes» y lo usan todas las pantallas que generan o descargan un CV: ATS, adaptado a una oferta, versión guardada).
 * Se manda en cada petición a `/api/ats`; el servidor valida cada campo y, si algo no es válido, usa el de siempre.
 */
export const DESIGN_KEY = "sooosh:diseno-cv:v1"
/** «Automático según tu país»: la persona lo elige en Ajustes y el país sale de su perfil; `getDesign()` lo resuelve a A4 o Carta antes de pedir cualquier archivo. */
export const PAPER_AUTO_KEY = "sooosh:diseno-cv:hoja-auto"
export const COUNTRY_KEY = "sooosh:diseno-cv:pais"
const EVENT = "sooosh:diseno-cv-cambio"
let cache: { raw: string | null; value: AtsDesign } = { raw: null, value: DEFAULT_DESIGN }

/** Quien guarda en la cuenta: se avisa cada vez que la persona cambia el diseño aquí (no cuando llega de la cuenta). */
let onLocalChange: (() => void) | null = null
export function setDesignChangeListener(fn: (() => void) | null) {
  onLocalChange = fn
}
const changed = () => onLocalChange?.()

/** Lo que está guardado en este navegador, tal cual (sin resolver «según tu país»): es lo que se guarda en la cuenta. */
export function readStoredDesign(): { design: AtsDesign; paperAuto: boolean } {
  let design = DEFAULT_DESIGN
  try {
    design = parseDesign(JSON.parse(localStorage.getItem(DESIGN_KEY) ?? "null"))
  } catch {
    /* sin almacenamiento o dato roto: el de siempre */
  }
  return { design, paperAuto: isPaperAuto() }
}

/** Pone en este navegador el diseño que viene de la cuenta, sin volver a guardarlo en ella. */
export function applyRemoteDesign(design: AtsDesign, paperAuto: boolean) {
  try {
    localStorage.setItem(DESIGN_KEY, JSON.stringify(parseDesign(design)))
    if (paperAuto) localStorage.setItem(PAPER_AUTO_KEY, "1")
    else localStorage.removeItem(PAPER_AUTO_KEY)
    window.dispatchEvent(new Event(EVENT))
  } catch {
    /* sin almacenamiento */
  }
}

export function getDesign(): AtsDesign {
  if (typeof window === "undefined") return DEFAULT_DESIGN
  let raw: string | null = null
  try {
    raw = localStorage.getItem(DESIGN_KEY)
  } catch {
    return DEFAULT_DESIGN
  }
  let auto: string | null = null
  let country: string | null = null
  try {
    auto = localStorage.getItem(PAPER_AUTO_KEY)
    country = localStorage.getItem(COUNTRY_KEY)
  } catch {
    /* sin almacenamiento */
  }
  const sig = `${raw}|${auto}|${country}`
  if (sig === cache.raw) return cache.value
  let value = DEFAULT_DESIGN
  try {
    value = parseDesign(JSON.parse(raw ?? "null"))
  } catch {
    value = DEFAULT_DESIGN
  }
  if (auto === "1") value = { ...value, paper: paperForCountry(country) }
  cache = { raw: sig, value }
  return value
}

/** Lo mismo, reactivo (para pantallas). */
export function usePaperAuto(): boolean {
  return useSyncExternalStore(subscribe, isPaperAuto, () => false)
}

/** ¿Está elegido «Automático según tu país»? */
export function isPaperAuto(): boolean {
  try {
    return localStorage.getItem(PAPER_AUTO_KEY) === "1"
  } catch {
    return false
  }
}

export function setPaperAuto(on: boolean) {
  try {
    if (on) localStorage.setItem(PAPER_AUTO_KEY, "1")
    else localStorage.removeItem(PAPER_AUTO_KEY)
    window.dispatchEvent(new Event(EVENT))
    changed()
  } catch {
    /* sin almacenamiento */
  }
}

/** El país de la persona (de su perfil), para resolver el tamaño de hoja automático. */
export function rememberCountry(country: string) {
  try {
    if (localStorage.getItem(COUNTRY_KEY) !== country) {
      localStorage.setItem(COUNTRY_KEY, country)
      window.dispatchEvent(new Event(EVENT))
    }
  } catch {
    /* sin almacenamiento */
  }
}

export function setDesign(patch: Partial<AtsDesign>): boolean {
  try {
    localStorage.setItem(DESIGN_KEY, JSON.stringify(parseDesign({ ...getDesign(), ...patch })))
    window.dispatchEvent(new Event(EVENT))
    changed()
    return true
  } catch {
    return false
  }
}

export function resetDesign() {
  try {
    localStorage.removeItem(DESIGN_KEY)
    localStorage.removeItem(PAPER_AUTO_KEY)
    window.dispatchEvent(new Event(EVENT))
    changed()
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
