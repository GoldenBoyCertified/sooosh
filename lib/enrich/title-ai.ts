import { z } from "zod"
import { getProvider } from "@/lib/ai"
import { fold } from "@/lib/keywords/normalize"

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
