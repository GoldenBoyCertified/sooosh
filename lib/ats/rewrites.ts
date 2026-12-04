import { z } from "zod"
import { getProvider } from "@/lib/ai"
import { fold } from "@/lib/keywords/normalize"
import { cleanBullet } from "@/lib/ats/model"
import type { CV } from "@/lib/schemas/cv"

/**
 * Redacción de viñetas con la IA local (Juan, 3-dic-2026). SOLO se proponen las viñetas que abren con una fórmula débil («Responsable de…», «Responsible for…», «Duties included…»): se
 * proponen con un verbo de acción (Harvard y MIT lo piden). El modelo recibe una viñeta a la vez y un verificador rechaza cualquier propuesta que traiga una cifra distinta o una palabra
 * que no estaba en la viñeta (salvo el verbo inicial). Nada se aplica sin que la persona lo acepte; el servidor vuelve a verificar lo aceptado antes de usarlo.
 */
export type Rewrite = { before: string; after: string }

const WEAK_LEAD = /^(?:responsable\s+(?:de|del|por)|encargad[oa]\s+(?:de|del)|a\s+cargo\s+de|funciones\s*:|responsible\s+for|in\s+charge\s+of|duties\s+(?:included?|were)|tasked\s+with|worked\s+on|helped\s+with)\b/i
export const isWeakBullet = (b: string) => WEAK_LEAD.test(cleanBullet(b))

const STOP = new Set("de del la el los las y e o u a al en con para por un una unos unas the and of to for with in on at by as".split(" "))
const words = (s: string) => fold(s).split(/[^a-z0-9ñ]+/).filter(Boolean)
const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).sort().join("|")

/** ¿La propuesta dice lo mismo, con las mismas cifras y sin palabras nuevas (salvo el verbo con el que abre)? */
export function isGroundedRewrite(before: string, after: string): boolean {
  const a = cleanBullet(after)
  const b = cleanBullet(before)
  if (a.length < 12 || a.length > b.length + 10 || fold(a) === fold(b) || isWeakBullet(a)) return false
  if (numbers(a) !== numbers(b)) return false
  if (/[\n\r]|https?:|@/.test(a)) return false
  const known = new Set(words(b))
  const w = words(a)
  return w.every((x, i) => i === 0 || STOP.has(x) || known.has(x) || [...known].some((k) => k.length > 4 && x.length > 4 && k.slice(0, 5) === x.slice(0, 5))) // la raíz conjugada («diseño» → «diseñé»)
}

const schema = z.object({ bullet: z.string().min(1).max(500) })
const SYSTEM = `Reescribes UNA viñeta de un currículum para que empiece con un verbo de acción en pasado (sin «responsable de», sin «encargado de»), en el MISMO idioma de la viñeta.
Usa SOLO las ideas y palabras de la viñeta: no agregues cifras, herramientas, nombres, empresas ni resultados, y no la hagas más larga. Una sola línea, sin viñeta ni comillas.
Responde únicamente con el JSON {"bullet": "..."}.`

const MAX_BULLETS = 8

/** Viñetas con una fórmula débil, en el orden del CV (tope: 8 por pedido, para que la espera sea corta). */
export function weakBullets(cv: CV): string[] {
  return [...new Set(cv.experience.flatMap((e) => e.bullets).map(cleanBullet).filter((b) => b && isWeakBullet(b)))].slice(0, MAX_BULLETS)
}

export async function proposeRewrites(cv: CV, signal?: AbortSignal): Promise<Rewrite[]> {
  const out: Rewrite[] = []
  for (const before of weakBullets(cv)) {
    if (signal?.aborted) break
    try {
      const { data } = await getProvider({ temperature: 0.3 }).generateStructured({ system: SYSTEM, user: `Viñeta: ${before}`, schema, signal, options: { numPredict: 120 } })
      const after = cleanBullet(data.bullet.replace(/^["“«]+|["”»]+$/g, ""))
      if (isGroundedRewrite(before, after)) out.push({ before, after })
    } catch {
      /* sin Ollama o sin respuesta válida: esa viñeta se queda como está */
    }
  }
  return out
}

/** Aplica las propuestas aceptadas (cada una vuelve a verificarse y debe coincidir con una viñeta del CV). */
export function applyRewrites(cv: CV, accepted: Rewrite[]): CV {
  const ok = new Map(accepted.filter((r) => isGroundedRewrite(r.before, r.after)).map((r) => [r.before, cleanBullet(r.after)]))
  if (!ok.size) return cv
  return { ...cv, experience: cv.experience.map((e) => ({ ...e, bullets: e.bullets.map((b) => ok.get(cleanBullet(b)) ?? b) })) }
}
