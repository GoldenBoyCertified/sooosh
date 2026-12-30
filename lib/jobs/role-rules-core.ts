import { fold } from "@/lib/keywords/normalize"

/**
 * Reglas de cargos editables (Juan, 30-dic-2026). Una regla es una lista de palabras: el título las debe contener TODAS (por defecto, preciso)
 * o CUALQUIERA. «incluir» ubica el título en una familia cuando las reglas fijas no lo resolvieron; «excluir» lo saca del alcance y manda
 * siempre. Las palabras se comparan sin tildes ni mayúsculas y como palabra completa (o prefijo: «diseñ» no, «diseñador» sí solo si se escribe).
 */
export type RoleRule = { id: string; kind: "incluir" | "excluir"; family: string | null; words: string[]; matchAll: boolean; note: string | null; active: boolean }

export const MAX_WORDS = 8
export const MIN_WORD_LENGTH = 2

/** Normaliza lo que escribe la persona: sin tildes, en minúsculas, sin repetidas ni vacías, sin símbolos. */
export function cleanWords(words: string[]): string[] {
  const out: string[] = []
  for (const w of words) for (const part of fold(w).split(/[^a-z0-9+#.]+/)) if (part.length >= MIN_WORD_LENGTH && !out.includes(part)) out.push(part)
  return out.slice(0, MAX_WORDS)
}

const hasWord = (title: string, word: string) => new RegExp(`(^|[^a-z0-9])${word.replace(/[.*+?^${}()|[\]\\#]/g, "\\$&")}([^a-z0-9]|$)`).test(title)

/** ¿El título (ya normalizado con `fold`) cumple la regla? */
export function ruleMatches(rule: Pick<RoleRule, "words" | "matchAll">, foldedTitle: string): boolean {
  if (!rule.words.length) return false
  return rule.matchAll ? rule.words.every((w) => hasWord(foldedTitle, w)) : rule.words.some((w) => hasWord(foldedTitle, w))
}

let current: RoleRule[] = []
/** Las reglas activas que usa `classifyRole`. La sincronización las carga al iniciar; sin cargar, no hay reglas extra. */
export const setRoleRules = (rules: RoleRule[]) => {
  current = rules.filter((r) => r.active)
}
export const getRoleRules = () => current
