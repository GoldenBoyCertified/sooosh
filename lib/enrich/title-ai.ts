import { z } from "zod"
import { getProvider } from "@/lib/ai"
import { sql } from "drizzle-orm"
import { AIError } from "@/lib/ai"
import type { Db } from "@/lib/db"
import { fold } from "@/lib/keywords/normalize"
import { isLinkedInPost, postHeadline, postRole } from "@/lib/offer/post"

/**
 * Segunda pasada del título con el modelo LOCAL (Ollama), solo para los que las reglas (`refineTitle`) no dejaron limpios. Corre en tu Mac (`scripts/refine-titles-ai.mjs`),
 * nunca en la nube ni al abrir la app. El modelo no escribe nada nuevo: solo elige qué parte del título es el cargo, y el código rechaza cualquier palabra que no estuviera ya en él.
 */
export const suspicious = (title: string) => title.length > 80 || /^#|\/\/|\b(?:buscamos|requerimos)\b/i.test(title)

const schema = z.object({ title: z.string().min(3).max(120) })
const PROMPT = `Recibes el título de una oferta de trabajo que mezcla el nombre del cargo con otras cosas (requisitos, lugar, modalidad, códigos, frases de reclutador).
Devuelve SOLO el nombre del cargo, copiando sus palabras tal cual aparecen, sin agregar ninguna. Ejemplo: "Encargado de Bodega - Experiencia en SAP / 5 años" → {"title":"Encargado de Bodega"}.
Responde únicamente con el JSON {"title": "..."}.`

const words = (s: string) => fold(s).split(/[^a-z0-9+#.]+/).filter(Boolean)

/** El título propuesto solo vale si es más corto y TODAS sus palabras estaban en el original (anti-invención). */
export function acceptTitle(original: string, proposed: string): string | null {
  const p = proposed.replace(/\s+/g, " ").trim().replace(/^["']|["']$/g, "")
  if (p.length < 4 || p.length >= original.length) return null
  const have = new Set(words(original))
  if (!words(p).every((w) => have.has(w))) return null
  // El cargo empieza donde empieza el título y no es un trocito: si se pierde la primera palabra o más de la mitad, se descarta.
  if (words(p)[0] !== words(original)[0] || p.length < original.length * 0.4) return null
  return p
}

export async function aiTitle(title: string, signal?: AbortSignal): Promise<string | null> {
  const { data } = await getProvider().generateStructured({ system: PROMPT, user: `Título: ${title}`, schema, signal, options: { numPredict: 60 } })
  return acceptTitle(title, data.title)
}

const FROM_TEXT = `Recibes el texto de una publicación de LinkedIn que anuncia una vacante. Devuelve SOLO el nombre del cargo que se busca, copiando sus palabras tal cual aparecen en el texto, sin agregar ninguna.
No devuelvas saludos, frases como "la siguiente vacante", nombres de empresa ni requisitos. Responde únicamente con el JSON {"title": "..."}.`

/** Para una publicación guardada sin cargo claro: el modelo elige el cargo del texto; solo vale si TODAS sus palabras están en el texto (anti-invención). */
export function acceptFromText(text: string, proposed: string): string | null {
  const p = proposed.replace(/\s+/g, " ").trim().replace(/^["']|["']$/g, "")
  if (p.length < 4 || p.length > 80) return null
  const have = new Set(words(text))
  return words(p).every((w) => have.has(w)) ? p : null
}

/**
 * Tarea de tu Mac (fase «enrich» de `pnpm sync`, que ya corre cada 3 h con launchd): las publicaciones de LinkedIn guardadas con el Atajo cuyo cargo las reglas no pudieron reconocer
 * se revisan con Ollama y su título se corrige. Cada una se revisa UNA vez (`offer.titleChecked`); si Ollama no responde, no se marca nada y se reintenta en la próxima corrida.
 */
export async function refineTrackedTitles(db: Db, limit = 10): Promise<{ checked: number; changed: number }> {
  const rows = (await db.execute(sql`select id, title, source_url, text from tracked_offers where text is not null and source_url ilike '%linkedin.com/%' and coalesce(offer->>'titleChecked', '') = '' order by created_at desc limit ${limit * 4}`)) as unknown as { id: string; title: string; source_url: string; text: string }[]
  let checked = 0
  let changed = 0
  for (const r of rows) {
    if (checked >= limit) break
    if (!isLinkedInPost(r.source_url) || postRole(r.text) || postHeadline(r.text)) continue
    try {
      const { data } = await getProvider().generateStructured({ system: FROM_TEXT, user: r.text.slice(0, 1800), schema, options: { numPredict: 60 } })
      const t = acceptFromText(r.text, data.title)
      if (t && t !== r.title) {
        await db.execute(sql`update tracked_offers set title = ${t}, offer = jsonb_set(jsonb_set(offer, '{title}', to_jsonb(${t}::text)), '{titleChecked}', 'true'::jsonb) where id = ${r.id}`)
        changed++
      } else await db.execute(sql`update tracked_offers set offer = jsonb_set(offer, '{titleChecked}', 'true'::jsonb) where id = ${r.id}`)
      checked++
    } catch (e) {
      if (e instanceof AIError) break // Ollama apagado o sin modelo: se reintenta en la próxima corrida
      throw e
    }
  }
  return { checked, changed }
}
