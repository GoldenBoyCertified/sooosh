import { readFileSync } from "node:fs"
import { it } from "vitest"
import { computeFit } from "@/lib/analysis/fit"
import { detectLang } from "@/lib/ats/lang"
import { generateSummary } from "@/lib/ats/summary"
import { pickBestSummary } from "@/lib/ats/summary-pick"
import { tailorCv } from "@/lib/ats/tailor"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

/**
 * Resumen «antes» (una sola versión, siempre ofrecida) contra «ahora» (varias versiones medidas, solo se ofrece si mejora el encaje), con el Ollama REAL, para un CV (BENCH_CV_JSON) y ofertas de diseño
 * (BENCH_OFFERS_JSON). Imprime por oferta: encaje del CV, encaje con el resumen de antes, y qué hace el ciclo nuevo. Los datos personales no se guardan en el repositorio.
 */
it("resumen: antes vs ahora", { timeout: 3_600_000 }, async () => {
  const cv = cvSchema.parse(JSON.parse(readFileSync(process.env.BENCH_CV_JSON!, "utf8")))
  const rows = (JSON.parse(readFileSync(process.env.BENCH_OFFERS_JSON!, "utf8")) as unknown[]).map((offer) => ({ offer }))
  let before = 0, after = 0, worse = 0, offered = 0, n = 0
  for (const r of rows) {
    const offer = offerSchema.safeParse(r.offer)
    if (!offer.success) continue
    n++
    const ordered = tailorCv(cv, offer.data).cv
    const lang = detectLang(ordered).lang
    const base = computeFit(ordered, offer.data).overall
    const old = await generateSummary(ordered, lang, { focus: offer.data.title })
    const oldScore = old.summary ? computeFit({ ...ordered, summary: old.summary }, offer.data).overall : base
    const t0 = Date.now()
    const pick = await pickBestSummary(ordered, offer.data, lang)
    const newScore = pick.summary ? pick.score! : base
    before += oldScore - base
    after += newScore - base
    if (oldScore < base) worse++
    if (pick.summary) offered++
    console.log(`#${n} base ${base.toFixed(1)} · antes (siempre ofrecido) ${old.summary ? oldScore.toFixed(1) : "sin resumen"} · ahora ${pick.summary ? newScore.toFixed(1) : "no se ofrece (" + pick.reason + ")"} · probadas ${pick.tried.map((t) => `${t.mode}:${t.score === null ? "x" : t.score.toFixed(1)}`).join(", ")} · ${Math.round((Date.now() - t0) / 1000)} s`)
  }
  console.log(`RESUMEN ${n} ofertas · cambio medio de encaje: antes ${(before / n).toFixed(2)} · ahora ${(after / n).toFixed(2)} · antes bajó el encaje en ${worse}/${n} · ahora se ofreció en ${offered}/${n}`)
})
