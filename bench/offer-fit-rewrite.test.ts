import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { it } from "vitest"
import { rewriteGroup } from "@/lib/ai/rewrite-cv"
import { computeFit } from "@/lib/analysis/fit"
import { tailorCv } from "@/lib/ats/tailor"
import { tagItems } from "@/lib/changes/propose"
import { runCvPipeline } from "@/lib/cv/pipeline"
import { extractTextFromFile } from "@/lib/extract"
import { rebuildCv } from "@/lib/rebuild/build"
import { rewriteGroups, type Decisions } from "@/lib/rewrite/groups"
import { cvCorpus } from "@/lib/rewrite/verify"
import { offerSchema } from "@/lib/schemas/offer"
import type { CV } from "@/lib/schemas/cv"

/**
 * Margen real del «ajuste a la oferta» con IA local (Ollama real). Para cada par CV–oferta: (1) como hoy, solo reordenar (`tailorCv`); (2) además, reescribir con la IA el resumen y las
 * viñetas de los DOS puestos más recientes con los términos de la oferta, y ACEPTAR todo lo que pase el verificador anti-invención (cota superior de «la persona acepta todo»).
 * Se mide cuánto sube el encaje (`computeFit`), cuántas propuestas se bloquean por inventar, si queda algo inventado (integridad + verificación del CV completo) y el tiempo.
 * El detalle con textos del CV va fuera del repositorio (BENCH_OUT).
 */
const CV_DIR = process.env.BENCH_CV_DIR ?? "Pruebas VC"
const OUT = process.env.BENCH_OUT ?? "/tmp/bench-rewrite"
const OFFERS = JSON.parse(readFileSync(process.env.BENCH_OFFERS ?? "/tmp/offers-15.json", "utf8")) as { id: string; class: "product" | "ux" | "ui"; title: string; offer: unknown }[]
const CVS = [
  "juan-buitrago-cv.pdf",
  "Juan-Buitrago-Semi-Senior-Product-designer.docx",
  "Juan_Buitrago_CV_Nubank_Product_Designer.pdf",
  "Juan_Buitrago_CV_MercadoLibre_Fury_Platform_UX_Senior.docx",
  "Juan_Buitrago_CV_Contra_Labs_UX_Designer_EN.pdf",
]
const NOW = new Date("2026-11-30")
const byClass = (c: string) => OFFERS.filter((o) => o.class === c)
/** Mismo reparto del banco de 50 pruebas; de las 5 ofertas de cada CV se toman la 1.ª (Product), la 3.ª (UX) y la 5.ª (UI). */
const offersFor = (i: number) => {
  const p = byClass("product"), u = byClass("ux"), ui = byClass("ui")
  return [p[(2 * i) % p.length], u[(2 * i + 1) % u.length], ui[i % ui.length]]
}
const counts = (fit: ReturnType<typeof computeFit>) => {
  const c = { cubierto: 0, relacionado: 0, ausente: 0 }
  for (const t of fit.coverage) c[t.status]++
  return c
}

it("margen del ajuste a la oferta con reescritura", async () => {
  mkdirSync(path.join(OUT, "cv-cache"), { recursive: true })
  const rows: Record<string, unknown>[] = []
  for (const [i, file] of CVS.entries()) {
    const cachePath = path.join(OUT, "cv-cache", `cv${i + 1}.json`)
    let cv: CV
    if (existsSync(cachePath)) cv = JSON.parse(readFileSync(cachePath, "utf8"))
    else {
      const ext = await extractTextFromFile(path.join(CV_DIR, file), path.extname(file))
      cv = (await runCvPipeline(ext.text, { now: NOW })).cv
      writeFileSync(cachePath, JSON.stringify(cv))
    }
    for (const o of offersFor(i)) {
      const parsed = offerSchema.safeParse(o.offer)
      if (!parsed.success) continue
      const offer = parsed.data
      const t0 = Date.now()
      try {
        const base = computeFit(cv, offer, { now: NOW })
        const tailored = tailorCv(cv, offer).cv
        const tail = computeFit(tailored, offer, { now: NOW })
        const items = []
        const groups = rewriteGroups(tailored).filter((g) => g === "summary" || g === "exp.0" || g === "exp.1")
        for (const g of groups) items.push(...tagItems(await rewriteGroup(tailored, offer, g, undefined, cvCorpus(cv))))
        const decisions: Decisions = Object.fromEntries(items.filter((x) => x.status === "changed").map((x) => [x.id, { status: "accepted" as const }]))
        const { cv: final, report } = rebuildCv({ cv: tailored, offer, items, decisions, source: cvCorpus(cv), now: NOW })
        const after = report.fitAfter
        rows.push({
          cv: `cv${i + 1}`, offer: o.id, cls: o.class,
          fitOriginal: base.overall, fitTailored: tail.overall, fitRewritten: after.overall, gainFromRewrite: after.overall - tail.overall,
          coverageTailored: counts(tail), coverageRewritten: counts(after),
          proposals: items.length, changed: items.filter((x) => x.status === "changed").length, kept: items.filter((x) => x.status === "kept").length,
          accepted: report.counts.aceptado, blocked: report.blocked.length, integrityIssues: report.integrity.length, verificationFindings: report.verification.length,
          ms: Date.now() - t0,
          examples: items.filter((x) => x.status === "changed").slice(0, 3).map((x) => ({ from: x.original, to: x.proposed })),
        })
        void final
      } catch (e) {
        rows.push({ cv: `cv${i + 1}`, offer: o.id, cls: o.class, error: (e as Error).message.slice(0, 120), ms: Date.now() - t0 })
      }
      console.log(`${rows.length}/15`, JSON.stringify({ cv: `cv${i + 1}`, gain: (rows.at(-1) as { gainFromRewrite?: number }).gainFromRewrite }))
      writeFileSync(path.join(OUT, "rewrite-rows.json"), JSON.stringify({ model: process.env.OLLAMA_MODEL, rows }, null, 2))
    }
  }
}, 3 * 60 * 60_000)
