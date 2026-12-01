import { readFileSync } from "node:fs"
import { it } from "vitest"
import { fitSummary } from "@/lib/jobs/fit-summary"
import { CONFIRMED_CATEGORY } from "@/lib/offer/adapt-diff"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

/** Cuánto sube el encaje si la persona confirma TODO lo que se le ofrece confirmar (cota superior: supone que de verdad lo ha hecho). Sin IA. */
it("ganancia de confirmar habilidades", () => {
  const cv = cvSchema.parse(JSON.parse(readFileSync(process.env.BENCH_CV_JSON!, "utf8")))
  const offers = JSON.parse(readFileSync(process.env.BENCH_OFFERS_JSON!, "utf8")) as unknown[]
  let sum = 0
  let n = 0
  for (const o of offers) {
    const offer = offerSchema.parse(o)
    const b = fitSummary(cv, offer)
    const items = b.confirmable ?? []
    const a = fitSummary(cvSchema.parse({ ...cv, skills: [...cv.skills, { category: CONFIRMED_CATEGORY, items }] }), offer)
    n++
    console.log(`CONF cubiertas antes ${(b.covered ?? []).length} · después ${(a.covered ?? []).length} · relacionadas ${(b.related ?? []).length}→${(a.related ?? []).length}`)
    sum += (a.score ?? 0) - (b.score ?? 0)
    console.log(`CONF #${n} ${b.score} → ${a.score} con ${items.length} confirmables (${items.join(", ")})`)
  }
  console.log(`CONF RESUMEN ${n} ofertas · ganancia media si confirma todo: +${(sum / n).toFixed(1)}`)
})
