import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { it } from "vitest"
import { computeFit } from "@/lib/analysis/fit"
import { contentKeys } from "@/lib/keywords"
import { fold } from "@/lib/keywords/normalize"
import { tailorCv } from "@/lib/ats/tailor"
import { verbFixes } from "@/lib/offer/verb-fixes"
import { applyBulletEdits } from "@/lib/offer/figure-candidates"
import { cvCorpus, verifyNoInvention } from "@/lib/rewrite/verify"
import { cvSchema, type CV } from "@/lib/schemas/cv"
import { offerSchema, type Offer } from "@/lib/schemas/offer"

/** Cuánto subiría el encaje cada palanca «honesta» (sin IA, solo con lo que el CV ya dice), con los CV y ofertas del plan de pruebas. */
it("palancas de encaje", () => {
  const dirs = (process.env.BENCH_CV_DIRS ?? "").split(",")
  const seen = new Set<string>()
  const files = dirs.flatMap((d) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((n) => [`cv${n}.json`, `cv${String(n).padStart(2, "0")}.json`].map((f) => path.join(d, f)))).filter(existsSync).filter((f) => { const k = path.basename(f).replace(/\D/g, "").replace(/^0/, ""); return seen.has(k) ? false : (seen.add(k), true) })
  const cvs = files.map((f) => cvSchema.parse(JSON.parse(readFileSync(f, "utf8"))))
  const offers = (JSON.parse(readFileSync(process.env.BENCH_OFFERS!, "utf8")) as { offer: unknown }[]).map((o) => offerSchema.parse(o.offer))
  const fit = (cv: CV, o: Offer) => computeFit(cv, o).overall

  // A: sumar al resumen una frase con los términos de la oferta que el CV YA cubre y el resumen no nombra
  const addTerms = (cv: CV, o: Offer): CV => {
    const f = computeFit(cv, o)
    const corpus = cvCorpus({ ...cv, sectionOrder: undefined })
    const sum = fold(cv.summary ?? "")
    const terms = f.coverage.filter((c) => c.term.necessity !== "contexto" && c.term.canonical && c.status === "cubierto" && !c.term.aliases.some((a) => sum.includes(fold(a))) && verifyNoInvention(corpus, c.term.label).ok).slice(0, 4).map((c) => c.term.label)
    if (!terms.length) return cv
    const base = (cv.summary ?? "").trim()
    return { ...cv, summary: `${base}${base && !/[.!?]$/.test(base) ? "." : ""} Experiencia en ${terms.join(", ")}.`.trim() }
  }
  // B: titular = el cargo propio (de la experiencia) que más se parece al rol que busca la oferta
  const headlineFromRole = (cv: CV, o: Offer): CV => {
    const want = contentKeys(o.title)
    const score = (t: string) => { const k = new Set(contentKeys(t)); return want.length ? want.filter((w) => k.has(w)).length / want.length : 0 }
    const cur = score(`${cv.header.headline ?? ""} ${cv.experience[0]?.role ?? ""}`)
    const best = [...cv.experience].sort((a, b) => score(b.role) - score(a.role))[0]
    return best && score(best.role) > cur ? { ...cv, header: { ...cv.header, headline: best.role } } : cv
  }
  // C: anteponer un verbo neutro a las viñetas que no empiezan con verbo de acción (cota superior)
  const verbs = (cv: CV): CV => applyBulletEdits(cv, verbFixes(cv).map((v) => ({ from: v.from, to: v.to })))

  const names = ["base (reordenado)", "A resumen con términos que el CV cubre", "B titular = cargo propio afín", "C verbos (los de los 3 últimos puestos)", "A + B", "A + B + C"]
  const sums = names.map(() => 0)
  let n = 0
  for (const cv of cvs) for (const o of offers) {
    const t = tailorCv(cv, o).cv
    const base = fit(t, o)
    const a = addTerms(t, o), b = headlineFromRole(t, o), c = verbs(t)
    const ab = headlineFromRole(addTerms(t, o), o)
    const abc = verbs(ab)
    ;[base, fit(a, o), fit(b, o), fit(c, o), fit(ab, o), fit(abc, o)].forEach((v, i) => (sums[i] += v))
    n++
  }
  console.log(`LEV ${cvs.length} CV × ${offers.length} ofertas = ${n}`)
  names.forEach((nm, i) => console.log(`LEV ${nm.padEnd(40)} encaje medio ${(sums[i] / n).toFixed(2)} · ganancia ${((sums[i] - sums[0]) / n).toFixed(2)}`))
})
