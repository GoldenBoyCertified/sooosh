import { z } from "zod"
import { verifyNoInvention, type Violation } from "@/lib/rewrite/verify"
import type { AIProvider } from "./types"
import { getProvider } from "./index"

/**
 * Logros con cifras REALES (1-dic-2026, paso 4 del plan). La IA NO inventa ninguna cifra: la persona escribe el dato que sí tiene («30 % menos abandono», «12 personas») y la IA solo reescribe SU logro
 * para que lo incluya, empezando con un verbo de acción. El resultado pasa el verificador anti-invención con el logro original + el dato de la persona como únicas fuentes, y además debe traer todas las cifras
 * que ella dio. Si no pasa (tras un reintento con lo que falló), no se ofrece nada.
 */
const schema = z.object({ text: z.string().trim().min(10).max(400) })

export const BULLET_SYSTEM = `Eres un editor de currículums. Reescribes UN logro de un CV para incluir un dato real que la persona acaba de darte.

REGLAS (no negociables):
- Usa SOLO los hechos del logro original y el dato de la persona. Está PROHIBIDO añadir cifras, porcentajes, fechas, empresas, herramientas, tecnologías o resultados que no estén en esos dos textos.
- El dato de la persona debe aparecer en el logro tal cual (sus cifras exactas), integrado de forma natural.
- Empieza con un verbo de acción en pasado (primera persona implícita, sin «yo»). Un solo logro, una sola frase, máximo 30 palabras. Conserva el idioma del logro original.
Responde únicamente con el JSON {"text": "..."}.`

export type BulletFigureResult = { text: string | null; reason?: "sin-dato" | "no-paso-verificacion" | "ia-no-disponible"; violations?: string[] }

const numbersIn = (s: string) => s.match(/\d+(?:[.,]\d+)*/g) ?? []
const squash = (n: string) => n.replace(/[.,]/g, "")

export async function rewriteBulletWithFigure(opts: { bullet: string; datum: string; context?: string; provider?: AIProvider; signal?: AbortSignal }): Promise<BulletFigureResult> {
  const bullet = opts.bullet.trim()
  const datum = opts.datum.trim()
  // El dato debe traer al menos una cifra: sin ella no hay nada que verificar ni que aportar.
  const datumNumbers = numbersIn(datum)
  if (!bullet || datumNumbers.length === 0) return { text: null, reason: "sin-dato" }
  try {
    const provider = opts.provider ?? getProvider({ temperature: 0.2 })
    const guard = `${bullet}\n${datum}`
    let avoid: string[] = []
    let last: BulletFigureResult = { text: null, reason: "no-paso-verificacion" }
    for (let attempt = 0; attempt < 2; attempt++) {
      const user = JSON.stringify({ logroOriginal: bullet, datoDeLaPersona: datum, ...(opts.context ? { puesto: opts.context } : {}), ...(avoid.length ? { noUsesEstasPalabras: avoid } : {}) })
      const res = await provider.generateStructured({ system: BULLET_SYSTEM, user, schema, signal: opts.signal, options: { numPredict: 200 } })
      const text = res.data.text.replace(/\s+/g, " ").trim()
      const v = verifyNoInvention(guard, text)
      const missing = datumNumbers.filter((n) => !numbersIn(text).some((m) => squash(m) === squash(n)))
      const tooLong = text.split(/\s+/).length > 40
      if (v.ok && missing.length === 0 && !tooLong) return { text }
      avoid = v.violations.map((x: Violation) => x.value)
      last = { text: null, reason: "no-paso-verificacion", violations: [...avoid, ...missing.map((m) => `falta ${m}`)] }
    }
    return last
  } catch {
    return { text: null, reason: "ia-no-disponible" }
  }
}
