import { z } from "zod"
import type { CV } from "@/lib/schemas/cv"

/**
 * El banco de historias (Juan, 11-dic-2026): los logros que la persona CONFIRMA, con sus propias palabras, para responder las preguntas abiertas de las postulaciones
 * («tu mayor logro», «algo que construiste») sin inventar nada: todo lo que se sugiera sale de aquí. Sin dependencias de servidor (lo usan el navegador y la base).
 */
export const MAX_STORIES = 12
export const LIMITS = { title: 80, context: 400, action: 600, result: 400, metric: 80, skill: 30, skills: 8, link: 200 } as const

const text = (max: number) => z.string().trim().max(max)
export const storySchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9-]{6,40}$/),
    title: text(LIMITS.title).min(1),
    /** La situación: dónde y por qué. */
    context: text(LIMITS.context).default(""),
    /** Lo que HIZO la persona (no el equipo). */
    action: text(LIMITS.action).default(""),
    /** Qué cambió. */
    result: text(LIMITS.result).default(""),
    /** La cifra que lo respalda, tal cual («−30 % de abandono»). */
    metric: text(LIMITS.metric).default(""),
    skills: z.array(text(LIMITS.skill).min(1)).max(LIMITS.skills).default([]),
    /** Un enlace al proyecto, si hay (http o https). */
    link: text(LIMITS.link).default("").refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v)),
    source: z.enum(["cv", "manual"]).default("manual"),
    updatedAt: z.string().max(40).default(""),
  })
  .refine((s) => s.context !== "" || s.action !== "" || s.result !== "", { message: "Escribe al menos qué hiciste, el contexto o el resultado." })
export type Story = z.infer<typeof storySchema>

/** Lee con cuidado lo que viene de la base: lo inválido se descarta, no rompe. */
export function parseStories(raw: unknown): Story[] {
  if (!Array.isArray(raw)) return []
  const out: Story[] = []
  for (const r of raw) {
    const s = storySchema.safeParse(r)
    if (s.success && !out.some((o) => o.id === s.data.id)) out.push(s.data)
    if (out.length >= MAX_STORIES) break
  }
  return out
}

/** Valida una petición de guardado: `{ stories }`, todas válidas, sin ids repetidos y hasta 12. */
export function parseStoriesRequest(raw: unknown): Story[] | null {
  if (!raw || typeof raw !== "object") return null
  const list = (raw as { stories?: unknown }).stories
  if (!Array.isArray(list) || list.length > MAX_STORIES) return null
  const out: Story[] = []
  for (const r of list) {
    const s = storySchema.safeParse(r)
    if (!s.success || out.some((o) => o.id === s.data.id)) return null
    out.push(s.data)
  }
  return out
}

/** Qué le falta a una historia para ser buena (se le muestra a la persona, sin obligarla). */
export function missingParts(s: Story): string[] {
  return [s.action === "" ? "lo que hiciste" : "", s.result === "" ? "el resultado" : "", s.metric === "" ? "una cifra" : ""].filter(Boolean)
}

// ---------------------------------------------------------------- sugerencias a partir del CV
const NUM = String.raw`\d+(?:[.,]\d+)*`
const UNIT = String.raw`(?:\s?%|\s(?:pts?|puntos|pasos|segundos|minutos|horas?|días?|semanas?|meses|mes|años?)(?!\p{L}))?`
/** De lo que mejor muestra un resultado a lo que menos: un cambio «de X a Y», una variación con signo, un porcentaje y, al final, una cantidad. */
const METRICS = [
  new RegExp(String.raw`(?<!\p{L})(?:de|from)\s${NUM}${UNIT}\s(?:a|to)\s${NUM}${UNIT}`, "iu"),
  new RegExp(String.raw`(?<![\p{L}\d])[+\-−]\s?${NUM}(?:\s?%|\s(?:pts?|puntos|pasos)(?!\p{L})(?:\sde\s\p{Lu}{2,})?)`, "u"),
  new RegExp(String.raw`(?<![\p{L}\d.,])${NUM}\s?%`, "u"),
  // Una cantidad con lo que cuenta («60 componentes»). No sirven el tamaño de una muestra («n = 40»), un año ni el número dentro de «B2B».
  new RegExp(String.raw`(?<![\p{L}\d.,]|=\s?)(?!(?:19|20)\d\d(?!\d))\+?${NUM}(?:[kKM](?!\p{L}))?(?:\s(?:mil|millones))?\s\p{L}{3,}`, "u"),
]

/** La cifra de una viñeta, copiada tal cual, y su peso (menor = mejor; `METRICS.length` = no tiene). */
export function bulletMetric(bullet: string): { metric: string; rank: number } {
  for (const [rank, re] of METRICS.entries()) {
    const m = re.exec(bullet)?.[0]
    if (m) return { metric: m.slice(0, LIMITS.metric), rank }
  }
  return { metric: "", rank: METRICS.length }
}

/** Un identificador estable a partir del texto (la misma viñeta siempre da el mismo id, así no se sugiere dos veces). */
function hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = (h * 33) ^ s.charCodeAt(i)
  return `cv-${(h >>> 0).toString(36)}`
}

/**
 * Candidatas sacadas de las viñetas de la experiencia de «Your resume»: TODOS los empleos, en el orden del CV, y dentro de cada uno las de mejor cifra primero. NO inventan:
 * la acción es la viñeta TAL CUAL y la cifra es un trozo de la propia viñeta; el contexto y el resultado los completa la persona. No repite lo que ya está en el banco.
 */
export function suggestFromCv(cv: CV, existing: Story[]): Story[] {
  const used = new Set(existing.map((s) => s.id))
  return (cv.experience ?? []).flatMap((e) => {
    const cands: { s: Story; rank: number }[] = []
    for (const b of e.bullets ?? []) {
      const bullet = b.trim().slice(0, LIMITS.action)
      const id = hash(`${e.company}|${e.role}|${bullet}`)
      if (!bullet || used.has(id) || existing.some((s) => s.action === bullet)) continue
      const { metric, rank } = bulletMetric(bullet)
      cands.push({ rank, s: { id, title: `${e.role} · ${e.company}`.slice(0, LIMITS.title), context: "", action: bullet, result: "", metric, skills: [], link: "", source: "cv", updatedAt: "" } })
    }
    return cands.sort((a, b) => a.rank - b.rank).map((c) => c.s)
  })
}
