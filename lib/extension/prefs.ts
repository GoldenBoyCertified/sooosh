import { z } from "zod"
import { ENGLISH_LEVELS, isEnglishLevel, type EnglishLevel } from "@/extension/core/english"

/**
 * Preferencias de la extensión de formularios (Fase 4a). Todo apagado por defecto: la extensión nunca acepta casillas ni muestra «Enviar» si la persona no lo activó.
 * Sin dependencias de servidor: las usan el navegador (Ajustes) y la base.
 */
export type ExtensionPrefs = { showSend: boolean; autoAccept: boolean; /** Nivel de inglés que declara la persona (A1–C2) para preguntas como «English Level»; vacío = no lo declara. */ englishLevel?: EnglishLevel | null }
export const DEFAULT_EXTENSION_PREFS: ExtensionPrefs = { showSend: false, autoAccept: false, englishLevel: null }

const schema = z.object({ showSend: z.boolean(), autoAccept: z.boolean(), englishLevel: z.enum(ENGLISH_LEVELS).nullable().optional() })

/** Lee con cuidado lo que viene de la base o del navegador: lo que no sea un sí/no explícito queda apagado. */
export function parseExtensionPrefs(raw: unknown): ExtensionPrefs {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  return { showSend: r.showSend === true, autoAccept: r.autoAccept === true, englishLevel: isEnglishLevel(r.englishLevel) ? r.englishLevel : null }
}

/** Valida una petición de guardado (estricta: las dos claves y solo booleanos). */
export function parseExtensionPrefsRequest(raw: unknown): ExtensionPrefs | null {
  const r = schema.safeParse(raw)
  return r.success ? { showSend: r.data.showSend, autoAccept: r.data.autoAccept, englishLevel: r.data.englishLevel ?? null } : null
}
