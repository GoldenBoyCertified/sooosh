/**
 * Nivel de inglés (Juan, 10-dic-2026). La persona lo declara en Ajustes con la escala común europea (A1 a C2); cada formulario usa su propia lista
 * («Basic / Intermediate / Advanced / Fluent», «B1 – B2», «Native»…). Aquí se traduce SIN inventar: solo se elige una opción si hay UNA que corresponde con claridad;
 * si hay empate o ninguna se parece, se devuelve `undefined` y la elige la persona. Funciones puras.
 */
export const ENGLISH_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"] as const
export type EnglishLevel = (typeof ENGLISH_LEVELS)[number]
export const isEnglishLevel = (v: unknown): v is EnglishLevel => typeof v === "string" && (ENGLISH_LEVELS as readonly string[]).includes(v)

const POINT: Record<EnglishLevel, number> = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 }
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim()

/** Dónde cae una opción de un formulario en la escala (1 = A1 … 6 = C2), o `undefined` si no es un nivel («Select…», «Other», «Yes»). */
export function scoreOption(text: string): number | undefined {
  const t = fold(text)
  const codes = [...t.matchAll(/\b([abc][12])\b/g)].map((m) => POINT[m[1].toUpperCase() as EnglishLevel])
  if (codes.length) return codes.reduce((a, b) => a + b, 0) / codes.length
  if (/\b(native|nativo|nativa|bilingual|bilingue|materna|mother tongue)\b/.test(t)) return 6
  if (/\b(upper intermediate|intermedio alto|intermedio avanzado|intermediario avancado)\b/.test(t)) return 4
  if (/\b(fluent|fluido|fluida|fluente|proficient|proficiente|professional|profesional|full professional)\b/.test(t)) return 5.5
  if (/\b(advanced|avanzado|avanzada|avancado|avancada)\b/.test(t)) return 5
  if (/\b(intermediate|intermedio|intermedia|intermediario|conversational|conversacional|working)\b/.test(t)) return 3.5
  if (/\b(basic|basico|basica|beginner|elementary|principiante|iniciante|elemental|limited|a little|poco)\b/.test(t)) return 1.5
  return undefined
}

/**
 * La opción de la lista que corresponde a `level`: la más cercana, con distancia de a lo sumo un nivel y sin empate. Hace falta que la lista parezca una escala
 * (al menos dos opciones reconocibles); con una sola opción reconocible no hay con qué comparar.
 */
export function pickEnglishOption(level: EnglishLevel, options: string[]): string | undefined {
  const scored = options.map((o) => ({ o, s: scoreOption(o) })).filter((x): x is { o: string; s: number } => x.s !== undefined)
  if (scored.length < 2) return undefined
  const want = POINT[level]
  const ranked = scored.map((x) => ({ ...x, d: Math.abs(x.s - want) })).sort((a, b) => a.d - b.d)
  if (ranked[0].d > 1) return undefined
  if (ranked[1] && ranked[1].d === ranked[0].d) return undefined
  return ranked[0].o
}
