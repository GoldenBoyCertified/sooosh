import { z } from "zod"
import { ENGLISH_LEVELS, isEnglishLevel, type EnglishLevel } from "@/extension/core/english"
import { normalizeGithub } from "@/extension/core/profile"

/**
 * Preferencias de la extensión de formularios (Fase 4a). Todo apagado por defecto: la extensión nunca acepta casillas ni muestra «Enviar» si la persona no lo activó.
 * Sin dependencias de servidor: las usan el navegador (Ajustes) y la base.
 */
export type ExtensionPrefs = { showSend: boolean; autoAccept: boolean; /** Nivel de inglés que declara la persona (A1–C2) para preguntas como «English Level»; vacío = no lo declara. */ englishLevel?: EnglishLevel | null; /** Enlace del perfil de GitHub (se guarda normalizado); vacío = no lo declara. */ github?: string | null }
export const DEFAULT_EXTENSION_PREFS: ExtensionPrefs = { showSend: false, autoAccept: false, englishLevel: null, github: null }

const schema = z.object({ showSend: z.boolean(), autoAccept: z.boolean(), englishLevel: z.enum(ENGLISH_LEVELS).nullable().optional(), github: z.string().max(200).nullable().optional() })

/** Lee con cuidado lo que viene de la base o del navegador: lo que no sea un sí/no explícito queda apagado. */
export function parseExtensionPrefs(raw: unknown): ExtensionPrefs {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  return { showSend: r.showSend === true, autoAccept: r.autoAccept === true, englishLevel: isEnglishLevel(r.englishLevel) ? r.englishLevel : null, github: normalizeGithub(r.github)?.url ?? null }
}

/** Valida una petición de guardado (estricta: las dos claves y solo booleanos). */
export function parseExtensionPrefsRequest(raw: unknown): ExtensionPrefs | null {
  const r = schema.safeParse(raw)
  if (!r.success) return null
  const github = r.data.github ? normalizeGithub(r.data.github) : null
  if (r.data.github && !github) return null // un texto que no es un usuario de GitHub no se guarda
  return { showSend: r.data.showSend, autoAccept: r.data.autoAccept, englishLevel: r.data.englishLevel ?? null, github: github?.url ?? null }
}
