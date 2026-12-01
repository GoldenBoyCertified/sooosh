import { readFileSync } from "node:fs"
import { it } from "vitest"
import { computeFit } from "@/lib/analysis/fit"
import { rewriteBulletWithFigure } from "@/lib/ai/bullet-figure"
import { cvSchema } from "@/lib/schemas/cv"
import { offerSchema } from "@/lib/schemas/offer"

/**
 * Reescribir un logro con la cifra REAL que da la persona (Ollama real). Se toman logros sin cifras de los CV (BENCH_CV_DIR_JSON: lista de archivos separada por comas) y se les da un dato de ejemplo
 * (en la vida real lo escribe la persona). Mide: cuántos pasan el verificador, tiempo, y cuánto sube el encaje (dimensión «logros») al aplicarlos. Sin datos personales en el repositorio.
 */
const DATA = ["bajó 30 % el abandono", "para 12 personas", "con más de 5.000 usuarios", "redujo 2 semanas el tiempo de entrega", "en 3 equipos", "y subió 18 % la conversión"]
it("logros con cifras reales", { timeout: 3_000_000 }, async () => {
  const files = (process.env.BENCH_CV_FILES ?? "").split(",").filter(Boolean)
  const offer = offerSchema.parse((JSON.parse(readFileSync(process.env.BENCH_OFFERS_JSON!, "utf8")) as unknown[])[1])
  let tried = 0, ok = 0, ms = 0, gain = 0, cvsN = 0
  for (const f of files) {
    const cv = cvSchema.parse(JSON.parse(readFileSync(f, "utf8")))
    const targets = cv.experience.flatMap((e, ei) => e.bullets.map((b, bi) => ({ ei, bi, b, role: `${e.role} · ${e.company}` }))).filter((x) => !/\d/.test(x.b)).slice(0, 4)
    const edited = structuredClone(cv)
    targets.forEach((t, i) => void i)
    for (const [i, t] of targets.entries()) {
      tried++
      const t0 = Date.now()
      const r = await rewriteBulletWithFigure({ bullet: t.b, datum: DATA[(tried + i) % DATA.length], context: t.role })
      ms += Date.now() - t0
      console.log(`BUL ${r.text ? "OK " : "NO "} ${r.text ? r.text.slice(0, 110) : (r.reason + " " + (r.violations ?? []).join(","))}`)
      if (r.text) {
        ok++
        edited.experience[t.ei].bullets[t.bi] = r.text
      }
    }
    const a = computeFit(cv, offer).overall
    const b = computeFit(edited, offer).overall
    gain += b - a
    cvsN++
    console.log(`BUL CV ${cvsN}: encaje ${a.toFixed(1)} → ${b.toFixed(1)} con ${targets.length} logros probados`)
  }
  console.log(`BUL RESUMEN ${tried} logros · pasan la verificación ${ok}/${tried} · tiempo medio ${(ms / Math.max(1, tried) / 1000).toFixed(1)} s · ganancia media de encaje por CV ${(gain / Math.max(1, cvsN)).toFixed(2)}`)
})
