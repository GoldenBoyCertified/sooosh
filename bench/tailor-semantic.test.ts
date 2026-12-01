import { readFileSync } from "node:fs"
import { it } from "vitest"
import { computeFit } from "@/lib/analysis/fit"
import { cosine, embed, resolveEmbedModel } from "@/lib/ai/embeddings"
import { tailorCv } from "@/lib/ats/tailor"
import { semanticScores } from "@/lib/ats/tailor-semantic"
import { cvSchema, type CV } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

/**
 * Orden por palabras (actual) contra orden por palabras + significado (bge-m3), para un CV y varias ofertas (Ollama real). Métricas: (1) encaje (`computeFit`); (2) relevancia SEMÁNTICA de los 2 primeros logros
 * de cada puesto (los que ve primero quien lee el CV) = similitud coseno máxima con lo que pide la oferta. Los datos personales no se guardan en el repositorio.
 */
it("orden por significado", { timeout: 1_800_000 }, async () => {
  const cv = cvSchema.parse(JSON.parse(readFileSync(process.env.BENCH_CV_JSON!, "utf8")))
  const offers = (JSON.parse(readFileSync(process.env.BENCH_OFFERS_JSON!, "utf8")) as unknown[]).map((o) => offerSchema.parse(o))
  const model = (await resolveEmbedModel())!
  const alphas = [0, 0.4, 0.7, 1.5]
  const sums = alphas.map(() => ({ fit: 0, rel: 0, moved: 0 }))
  let n = 0
  for (const offer of offers) {
    n++
    const sem = await semanticScores(cv, offer)
    const needs = [...offer.requirements, ...offer.responsibilities, ...offer.niceToHave].filter((x) => x.length >= 3)
    const needVecs = await embed(needs, model.model)
    const relevance = async (c: CV) => {
      const tops = c.experience.flatMap((e) => e.bullets.slice(0, 2))
      const vs = await embed(tops, model.model)
      return vs.reduce((a, v) => a + Math.max(...needVecs.map((q) => cosine(v, q))), 0) / Math.max(1, vs.length)
    }
    const row: string[] = []
    for (let i = 0; i < alphas.length; i++) {
      const t = tailorCv(cv, offer, alphas[i] === 0 ? {} : { semantic: sem!, alpha: alphas[i] })
      const fit = computeFit(t.cv, offer).overall
      const rel = await relevance(t.cv)
      sums[i].fit += fit
      sums[i].rel += rel
      sums[i].moved += t.report.bulletsMoved + t.report.skillsMoved
      row.push(`α${alphas[i]}: encaje ${fit.toFixed(1)} · relevancia ${rel.toFixed(3)} · movidos ${t.report.bulletsMoved + t.report.skillsMoved}`)
    }
    console.log(`SEM #${n} ${row.join(" | ")}`)
  }
  alphas.forEach((a, i) => console.log(`SEM RESUMEN α=${a}: encaje medio ${(sums[i].fit / n).toFixed(2)} · relevancia media de los 2 primeros logros ${(sums[i].rel / n).toFixed(3)} · movidos medio ${(sums[i].moved / n).toFixed(1)}`))
})
