import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { it } from "vitest"
import { computeFit } from "@/lib/analysis/fit"
import { DIMENSIONS } from "@/lib/analysis/rubric"
import { tailorCv } from "@/lib/ats/tailor"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

/** ¿Dónde se pierden los puntos de encaje? Por dimensión (peso y puntaje medio) y por criterio (cuántas veces no cumple o cumple a medias), con los CV y ofertas del plan de pruebas (sin IA). */
it("diagnóstico del encaje", () => {
  const dirs = (process.env.BENCH_CV_DIRS ?? "").split(",")
  const files = dirs.flatMap((d) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((n) => [`cv${n}.json`, `cv${String(n).padStart(2, "0")}.json`].map((f) => path.join(d, f)))).filter(existsSync)
  const seen = new Set<string>()
  const cvs = files.filter((f) => (seen.has(path.basename(f).replace(/\D/g, "")) ? false : seen.add(path.basename(f).replace(/\D/g, "")))).map((f) => cvSchema.parse(JSON.parse(readFileSync(f, "utf8"))))
  const offers = (JSON.parse(readFileSync(process.env.BENCH_OFFERS!, "utf8")) as { offer: unknown }[]).map((o) => offerSchema.parse(o.offer))
  const dim = new Map<string, { sum: number; n: number }>()
  const crit = new Map<string, { n: number; cumple: number; parcial: number; no: number; na: number }>()
  const loss = new Map<string, number>()
  let runs = 0
  for (const cv of cvs) for (const offer of offers) {
    const f = computeFit(tailorCv(cv, offer).cv, offer)
    runs++
    const app = f.scorecard.dimensions.filter((d) => d.applicable)
    const total = app.reduce((a, d) => a + (DIMENSIONS.find((x) => x.id === d.id)?.weight ?? 0), 0)
    for (const d of f.scorecard.dimensions) {
      const w = DIMENSIONS.find((x) => x.id === d.id)?.weight ?? 0
      const e = dim.get(d.id) ?? { sum: 0, n: 0 }
      if (d.applicable) { e.sum += d.score; e.n++; loss.set(d.id, (loss.get(d.id) ?? 0) + (w * (100 - d.score)) / 100 / total * 100) }
      dim.set(d.id, e)
      for (const fi of d.findings) {
        const c = crit.get(fi.criterion) ?? { n: 0, cumple: 0, parcial: 0, no: 0, na: 0 }
        c.n++
        if (fi.verdict === "cumple") c.cumple++
        else if (fi.verdict === "parcial") c.parcial++
        else if (fi.verdict === "no-cumple") c.no++
        else c.na++
        crit.set(fi.criterion, c)
      }
    }
  }
  console.log(`FIT CVs ${cvs.length} × ofertas ${offers.length} = ${runs}`)
  for (const d of DIMENSIONS) {
    const e = dim.get(d.id)!
    console.log(`FIT DIM ${d.id.padEnd(26)} peso ${String(d.weight).padStart(2)} · puntaje medio ${(e.sum / Math.max(1, e.n)).toFixed(0).padStart(3)} · se pierden ${((loss.get(d.id) ?? 0) / runs).toFixed(1)} puntos del total`)
  }
  for (const [k, c] of [...crit].sort((a, b) => (b[1].no + b[1].parcial * 0.5) - (a[1].no + a[1].parcial * 0.5)).slice(0, 14)) console.log(`FIT CRIT ${k.padEnd(22)} n=${c.n} · no cumple ${c.no} · parcial ${c.parcial} · cumple ${c.cumple} · n/a ${c.na}`)
})
