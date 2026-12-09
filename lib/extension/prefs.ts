import { z } from "zod"

/**
 * Preferencias de la extensión de formularios (Fase 4a). Todo apagado por defecto: la extensión nunca acepta casillas ni muestra «Enviar» si la persona no lo activó.
 * Sin dependencias de servidor: las usan el navegador (Ajustes) y la base.
 */
export type ExtensionPrefs = { showSend: boolean; autoAccept: boolean }
export const DEFAULT_EXTENSION_PREFS: ExtensionPrefs = { showSend: false, autoAccept: false }

const schema = z.object({ showSend: z.boolean(), autoAccept: z.boolean() })

/** Lee con cuidado lo que viene de la base o del navegador: lo que no sea un sí/no explícito queda apagado. */
export function parseExtensionPrefs(raw: unknown): ExtensionPrefs {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  return { showSend: r.showSend === true, autoAccept: r.autoAccept === true }
}

/** Valida una petición de guardado (estricta: las dos claves y solo booleanos). */
export function parseExtensionPrefsRequest(raw: unknown): ExtensionPrefs | null {
  const r = schema.safeParse(raw)
  return r.success ? { showSend: r.data.showSend, autoAccept: r.data.autoAccept } : null
}
