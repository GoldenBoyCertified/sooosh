import type { CV } from "@/lib/schemas/cv"
import { buildValues } from "@/extension/core/profile"
import type { SalaryExpectation } from "@/extension/core/salary"
import type { ExtensionPrefs } from "@/lib/extension/prefs"

/**
 * El lado de la APP del puente con la extensión de formularios (Fase 4a). La app habla con el script que la extensión inyecta SOLO en este origen,
 * por `window.postMessage`; si la extensión no está instalada nadie contesta y se devuelve `null`. La extensión nunca lee la cuenta: lo que recibe es lo que la app le manda aquí.
 */
export type ExtensionStatus = { connected: boolean; connectedAt?: string; cv?: boolean; campos?: number }
type Reply = { ok?: boolean; error?: string; connected?: boolean; connectedAt?: string; cv?: boolean; campos?: number }

export function askExtension(message: { type: "connect"; values: unknown; prefs: ExtensionPrefs; salary?: SalaryExpectation | null } | { type: "salary"; salary: SalaryExpectation | null } | { type: "disconnect" } | { type: "status" } | { type: "prefs"; prefs: ExtensionPrefs }, timeoutMs = 1500): Promise<Reply | null> {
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

/** Entrega a la extensión SOLO los valores llenables que salen del perfil de «Your resume» (nunca el CV completo). */
export async function connectExtension(cv: CV, prefs: ExtensionPrefs, salary: SalaryExpectation | null = null): Promise<{ ok: boolean; error?: string; campos?: number } | null> {
  const r = await askExtension({ type: "connect", values: buildValues(cv), prefs, salary }, 4000)
  return r ? { ok: r.ok === true, error: r.error, campos: r.campos } : null
}

export const disconnectExtension = () => askExtension({ type: "disconnect" })
export const sendExtensionPrefs = (prefs: ExtensionPrefs) => askExtension({ type: "prefs", prefs })

/** Reenvía la expectativa salarial (o `null` para borrarla) a la extensión ya conectada. */
export const sendExtensionSalary = (salary: SalaryExpectation | null) => askExtension({ type: "salary", salary })
