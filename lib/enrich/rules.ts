import { keepDescription } from "@/lib/offer/description"
import { and, eq, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { jobEnrichment, jobs } from "@/lib/db/schema"
import { splitSections, yearsFrom } from "@/lib/sources/sections"
import { offerSchema, type Offer } from "@/lib/schemas/offer"
import { isRich, mergeEnriched, MIN_TEXT_CHARS } from "./merge"

/**
 * Estructura una oferta POBRE con reglas, sin modelo de lenguaje: parte su texto original por títulos y viñetas (`splitSections`) y mezcla el resultado con
 * las mismas reglas que la IA (`mergeEnriched`: nunca se pisa lo que ya estaba, cada frase es una línea LITERAL del texto). Devuelve null si no logra dejarla «rica».
 * Corre en la nube (no necesita Ollama), así que vacía parte de la cola sin esperar al Mac.
 */
export function enrichByRules(current: Offer, text: string): { offer: Offer; added: number } | null {
  if (text.length < MIN_TEXT_CHARS) return null
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean)
  const sec = splitSections(lines)
  if (sec.requirements.length + sec.responsibilities.length + sec.niceToHave.length < 2) return null
  const extracted = offerSchema.parse({ ...current, requirements: sec.requirements, responsibilities: sec.responsibilities, niceToHave: sec.niceToHave, yearsExperience: yearsFrom(sec.requirements) })
  const merged = mergeEnriched(current, extracted)
  return merged.added > 0 && isRich(merged.offer) ? { offer: offerSchema.parse(merged.offer), added: merged.added } : null
}

/** Pasa por `enrichByRules` las ofertas activas de la cola. Las que quedan ricas se marcan «hecho» (y pierden el vector para recalcularlo); el resto sigue esperando a la IA. */
export async function drainByRules(db: Db, limit = 600, dryRun = false): Promise<{ checked: number; resolved: number }> {
  const rows = await db
    .select({ jobId: jobEnrichment.jobId, text: jobEnrichment.text, offer: jobs.offer })
    .from(jobEnrichment)
    .innerJoin(jobs, eq(jobs.id, jobEnrichment.jobId))
    .where(and(eq(jobEnrichment.status, "pendiente"), eq(jobs.status, "activa")))
    .limit(limit)
  let resolved = 0
  for (const r of rows) {
    if (!r.text) continue
    const res = enrichByRules(r.offer as Offer, r.text)
    if (!res) continue
    resolved++
    if (dryRun) continue
    await db.update(jobs).set({ offer: keepDescription(r.offer, res.offer), embedding: null }).where(eq(jobs.id, r.jobId))
    await db.update(jobEnrichment).set({ status: "hecho", text: null, processedAt: sql`now()`, ms: 0, error: null }).where(eq(jobEnrichment.jobId, r.jobId))
  }
  return { checked: rows.length, resolved }
}
