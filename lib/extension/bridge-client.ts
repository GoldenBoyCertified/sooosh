import type { CV } from "@/lib/schemas/cv"
import { buildValues } from "@/extension/core/profile"
import type { SalaryExpectation } from "@/extension/core/salary"
import type { ExtensionPrefs } from "@/lib/extension/prefs"
import { cvFileName } from "@/lib/pdf/filename"

/**
 * El lado de la APP del puente con la extensión de formularios (Fase 4a). La app habla con el script que la extensión inyecta SOLO en este origen,
 * por `window.postMessage`; si la extensión no está instalada nadie contesta y se devuelve `null`. La extensión nunca lee la cuenta: lo que recibe es lo que la app le manda aquí.
 */
export type ExtensionStatus = { connected: boolean; connectedAt?: string; cv?: boolean; campos?: number }
type Reply = { ok?: boolean; error?: string; connected?: boolean; connectedAt?: string; cv?: boolean; campos?: number }

export function askExtension(message: { type: "connect"; values: unknown; cv?: unknown; prefs: ExtensionPrefs; salary?: SalaryExpectation | null } | { type: "salary"; salary: SalaryExpectation | null } | { type: "profile"; values: unknown } | { type: "disconnect" } | { type: "status" } | { type: "prefs"; prefs: ExtensionPrefs }, timeoutMs = 1500): Promise<Reply | null> {
  const expect = message.type === "connect" ? "connected" : message.type === "disconnect" ? "disconnected" : message.type
  return new Promise((resolve) => {
    const done = (r: Reply | null) => {
      window.removeEventListener("message", on)
      clearTimeout(timer)
      resolve(r)
    }
    const on = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin) return
      const m = e.data as ({ source?: string; type?: string } & Reply) | null
      if (m?.source === "sooosh-ext" && m.type === expect) done(m)
    }
    const timer = setTimeout(() => done(null), timeoutMs)
    window.addEventListener("message", on)
    window.postMessage({ source: "sooosh-app", ...message }, window.location.origin)
  })
}

export async function extensionStatus(): Promise<ExtensionStatus | null> {
  const r = await askExtension({ type: "status" })
  return r ? { connected: r.connected === true, connectedAt: r.connectedAt, cv: r.cv, campos: r.campos } : null
}

/** Tope del CV que la extensión guarda (el mismo que `MAX_CV_BYTES` de `extension/core/store.ts`; si lo pasa, el CV no viaja y la persona lo adjunta a mano). */
export const MAX_CV_BYTES = 3 * 1024 * 1024

/** El CV en PDF, tal como se descarga de la app, listo para viajar a la extensión. `undefined` si no se pudo crear o pesa más del tope. */
export async function cvFileForExtension(cv: CV): Promise<{ name: string; mime: string; base64: string } | undefined> {
  try {
    const res = await fetch("/api/export", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cv, lang: "es", format: "pdf" }) })
    if (!res.ok) return undefined
    const bytes = new Uint8Array(await res.arrayBuffer())
    if (bytes.length === 0 || bytes.length > MAX_CV_BYTES) return undefined
    let bin = ""
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    return { name: cvFileName(cv.header.fullName, undefined, "pdf"), mime: "application/pdf", base64: btoa(bin) }
  } catch {
    return undefined
  }
}

/** Entrega a la extensión los valores llenables que salen del perfil de «Your resume» y el CV en PDF (para campos de archivo). Nunca el CV como texto ni como datos. */
export async function connectExtension(cv: CV, prefs: ExtensionPrefs, salary: SalaryExpectation | null = null): Promise<{ ok: boolean; error?: string; campos?: number; cv?: boolean } | null> {
  const file = await cvFileForExtension(cv)
  const r = await askExtension({ type: "connect", values: buildValues(cv), cv: file, prefs, salary }, 8000)
  return r ? { ok: r.ok === true, error: r.error, campos: r.campos, cv: r.cv } : null
}

export const disconnectExtension = () => askExtension({ type: "disconnect" })
export const sendExtensionPrefs = (prefs: ExtensionPrefs) => askExtension({ type: "prefs", prefs })

/** Reenvía la expectativa salarial (o `null` para borrarla) a la extensión ya conectada. */
export const sendExtensionSalary = (salary: SalaryExpectation | null) => askExtension({ type: "salary", salary })

let absentUntil = 0
let lastSent = ""
/**
 * Reenvío automático (Juan, 10-dic-2026): al guardar «Your resume», si la extensión está CONECTADA, se le reenvían en silencio los valores llenables para que no quede
 * desactualizada. Sin extensión o sin conexión no hace nada; el CV en PDF, las preferencias y el salario no se reenvían (siguen siendo los de «Conectar»).
 */
export async function syncExtensionProfile(cv: CV): Promise<void> {
  if (typeof window === "undefined" || Date.now() < absentUntil) return
  try {
    const st = await askExtension({ type: "status" }, 800)
    if (!st) {
      absentUntil = Date.now() + 60_000 // sin extensión: no se vuelve a preguntar en un minuto
      return
    }
    if (!st.connected) return
    const values = buildValues(cv)
    const sig = JSON.stringify(values)
    if (sig === lastSent) return
    const r = await askExtension({ type: "profile", values }, 2000)
    if (r?.ok) lastSent = sig
  } catch {
    /* es una comodidad: nunca debe estorbar el guardado */
  }
}
