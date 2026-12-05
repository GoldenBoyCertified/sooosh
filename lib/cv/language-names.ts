import type { AtsLang } from "@/lib/ats/headings"

/**
 * Los idiomas del CV se escriben en el idioma del DOCUMENTO (Juan, 5-dic-2026): un CV en español dice «Español (Nativo), Inglés (B2)», no «Spanish (Nativo), English (B2)».
 * Solo se traducen los nombres de idioma y los niveles de uso común que se reconocen exactos (sin tildes ni mayúsculas); cualquier otro texto (códigos como «B2», nombres raros) queda tal cual. Nada se inventa.
 */
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim()

// [español, inglés, otras formas reconocidas]
const NAMES: [string, string, ...string[]][] = [
  ["Español", "Spanish", "castellano"], ["Inglés", "English"], ["Portugués", "Portuguese"], ["Francés", "French"], ["Alemán", "German"], ["Italiano", "Italian"], ["Chino", "Chinese", "mandarin", "mandarín"],
  ["Japonés", "Japanese"], ["Coreano", "Korean"], ["Ruso", "Russian"], ["Árabe", "Arabic"], ["Neerlandés", "Dutch", "holandés", "holandes"], ["Catalán", "Catalan"], ["Hindi", "Hindi"], ["Turco", "Turkish"],
  ["Polaco", "Polish"], ["Sueco", "Swedish"], ["Hebreo", "Hebrew"], ["Griego", "Greek"], ["Vasco", "Basque", "euskera"], ["Gallego", "Galician"],
]
const LEVELS: [string, string, ...string[]][] = [
  ["Nativo", "Native", "native speaker", "lengua materna"], ["Bilingüe", "Bilingual"], ["Fluido", "Fluent"], ["Avanzado", "Advanced"], ["Intermedio", "Intermediate"], ["Básico", "Basic", "elemental", "beginner"],
  ["Profesional", "Professional", "professional working proficiency"], ["Conversacional", "Conversational"],
]

function build(list: [string, string, ...string[]][]): Map<string, [string, string]> {
  const m = new Map<string, [string, string]>()
  for (const [es, en, ...rest] of list) for (const form of [es, en, ...rest]) m.set(fold(form), [es, en])
  return m
}
const NAME_MAP = build(NAMES)
const LEVEL_MAP = build(LEVELS)

const translate = (map: Map<string, [string, string]>, text: string, lang: AtsLang): string => map.get(fold(text))?.[lang === "es" ? 0 : 1] ?? text

export const languageName = (name: string, lang: AtsLang): string => translate(NAME_MAP, name, lang)
export const languageLevel = (level: string, lang: AtsLang): string => translate(LEVEL_MAP, level, lang)

/** El texto de la sección Idiomas en el idioma del documento: «Español (Nativo), Inglés (B2)». */
export function languagesLine(languages: { name: string; level?: string }[], lang: AtsLang): string {
  return languages
    .map((l) => [languageName(l.name.replace(/\s+/g, " ").trim(), lang), l.level?.trim() && `(${languageLevel(l.level.replace(/\s+/g, " ").trim(), lang)})`].filter(Boolean).join(" "))
    .join(", ")
}
