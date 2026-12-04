import { z } from "zod"
import { getProvider } from "@/lib/ai"
import type { TopicIssue } from "@/lib/ats/verify"

/**
 * «Explícame cómo mejorarlo» de un tópico del resultado ATS. El modelo local (Ollama) recibe SOLO el nombre del tópico y las reglas que fallan (título, lo encontrado, cómo corregirlo): nunca el CV.
 * Escribe un consejo corto en español. Un verificador descarta cualquier cifra que no esté en esos datos; si Ollama no responde o no pasa la verificación, se devuelve el texto de las reglas.
 */
export type TopicAdvice = { advice: string; source: "ia" | "reglas" }

const schema = z.object({ advice: z.string().min(1).max(600) })
const SYSTEM = `Eres un asesor de currículos para lectores ATS. Te dan un tópico y las reglas que no cumple, con lo encontrado y cómo corregirlo.
Escribe en español, en 2 a 3 frases cortas (máximo 320 caracteres), por qué baja la nota y qué hacer. Usa SOLO los datos dados: no inventes cifras, nombres, herramientas ni logros, y no reescribas el CV de la persona.
Responde únicamente con el JSON {"advice": "..."}.`

const numbers = (s: string) => s.match(/\d+/g) ?? []

export const adviceFromRules = (issues: TopicIssue[]): string => issues.map((i) => i.fix || i.title).filter(Boolean).slice(0, 3).join(" ")

export async function adviseTopic(input: { label: string; issues: TopicIssue[] }, signal?: AbortSignal): Promise<TopicAdvice> {
  const facts = input.issues.map((i) => `- ${i.title}. Encontrado: ${i.detail || "—"}. Corrección: ${i.fix}`).join("\n")
  try {
    const { data } = await getProvider({ temperature: 0.3 }).generateStructured({ system: SYSTEM, user: `Tópico: ${input.label}\nReglas que no cumple:\n${facts}`, schema, signal, options: { numPredict: 200 } })
    const advice = data.advice.trim()
    const known = new Set(numbers(`${input.label} ${facts}`))
    if (advice.length >= 20 && advice.length <= 400 && numbers(advice).every((n) => known.has(n))) return { advice, source: "ia" }
  } catch {
    /* sin Ollama o sin respuesta válida: texto de las reglas */
  }
  return { advice: adviceFromRules(input.issues), source: "reglas" }
}
