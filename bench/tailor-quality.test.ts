import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { it } from "vitest"
import { renderAtsDocx } from "@/lib/ats/docx"
import { atsFileName } from "@/lib/ats/filename"
import { extractExtras, EMPTY_EXTRAS } from "@/lib/ats/enrich"
import { generateAts } from "@/lib/ats/generate"
import { detectLang } from "@/lib/ats/lang"
import { parseLocalVersion, cvStamp } from "@/lib/ats/local-version"
import { buildAtsDoc, withExtras } from "@/lib/ats/model"
import { renderAtsPdf } from "@/lib/ats/pdf"
import { generateSummary, summaryFacts } from "@/lib/ats/summary"
import { tailorCv } from "@/lib/ats/tailor"
import { atsToText } from "@/lib/ats/text"
import { combineReports, verifyAtsFile } from "@/lib/ats/verify"
import { computeFit } from "@/lib/analysis/fit"
import { runCvPipeline } from "@/lib/cv/pipeline"
import { extractTextFromFile } from "@/lib/extract"
import { lexicalCoverage } from "@/lib/match/engine"
import { checkIntegrity } from "@/lib/rebuild/build"
import { cvCorpus, verifyNoInvention } from "@/lib/rewrite/verify"
import { offerSchema, type Offer } from "@/lib/schemas/offer"
import type { CV } from "@/lib/schemas/cv"

/**
 * Calidad del motor «CV ATS → CV personalizado para una oferta» contra el Ollama REAL, con el MISMO flujo de `/api/ats` (acción `tailor`).
 * 10 CV reales (carpeta BENCH_CV_DIR) × 5 ofertas cada uno (de BENCH_OFFERS: Product / UX / UI Designer) = 50 pruebas.
 * Los datos personales NO se guardan en el repositorio: el detalle va a BENCH_OUT y a docs/BENCHMARKS.md solo el resumen sin nombres.
 *
 * Puntaje por prueba (0–100), definido ANTES de medir:
 *   · compuerta de integridad: si algo se inventó o se perdió (puestos, fechas, educación, habilidades o logros distintos a los del CV), 0.
 *   · si pasa: 50 % formato ATS del archivo adaptado (PDF y Word, el verificador de reglas) + 50 % encaje con la oferta (`computeFit`, la ficha de 9 dimensiones).
 * Aparte se informan el encaje antes/después (el aporte del motor), la cobertura léxica, los tiempos y el tamaño de lo que se guarda en el navegador.
 */
const CV_DIR = process.env.BENCH_CV_DIR ?? "Pruebas VC"
const OUT = process.env.BENCH_OUT ?? "/tmp/bench-tailor"
const OFFERS = JSON.parse(readFileSync(process.env.BENCH_OFFERS ?? "/tmp/offers-15.json", "utf8")) as { id: string; class: "product" | "ux" | "ui"; title: string; company: string | null; lang: string; offer: unknown }[]
const CVS: { key: string; file: string; kind: "diseño" | "adyacente" }[] = [
  { key: "cv01", file: "juan-buitrago-cv.pdf", kind: "diseño" },
  { key: "cv02", file: "Juan-Buitrago-Semi-Senior-Product-designer.docx", kind: "diseño" },
  { key: "cv03", file: "Juan_Buitrago_CV_Nubank_Product_Designer.pdf", kind: "diseño" },
  { key: "cv04", file: "Juan_Buitrago_CV_MercadoLibre_Fury_Platform_UX_Senior.docx", kind: "diseño" },
  { key: "cv05", file: "Juan_Buitrago_CV_Contra_Labs_UX_Designer_EN.pdf", kind: "diseño" },
  { key: "cv06", file: "Juan_Buitrago_CV_Service_Designer_UX_Research.docx", kind: "diseño" },
  { key: "cv07", file: "CV_Ejemplo_Valentina_Ortiz_UX_Researcher.pdf", kind: "diseño" },
  { key: "cv08", file: "CV_Ejemplo_Santiago_Herrera_Frontend_Developer.docx", kind: "adyacente" },
  { key: "cv09", file: "CV_Ejemplo_Laura_Martinez_Product_Owner.pdf", kind: "adyacente" },
  { key: "cv10", file: "CV_Ejemplo_Daniel_Cardenas_Analista_Funcional.docx", kind: "adyacente" },
]
const NOW = new Date("2026-11-30")
const byClass = (c: string) => OFFERS.filter((o) => o.class === c)
/** Asignación fija (sin azar): cada CV recibe 2 ofertas de Product, 2 de UX y 1 de UI. */
function offersFor(i: number) {
  const p = byClass("product"), u = byClass("ux"), ui = byClass("ui")
  return [p[(2 * i) % p.length], p[(2 * i + 1) % p.length], u[(2 * i + 1) % u.length], u[(2 * i + 2) % u.length], ui[i % ui.length]]
}
const pct = (xs: number[], q: number) => {
  const s = [...xs].sort((a, b) => a - b)
  const k = (s.length - 1) * q, lo = Math.floor(k), hi = Math.ceil(k)
  return s[lo] + (s[hi] - s[lo]) * (k - lo)
}
const sameMultiset = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())

type Row = Record<string, unknown> & { cv: string; kind: string; offer: string; cls: string; score: number }

it("calidad del CV personalizado (50 pruebas)", async () => {
  mkdirSync(OUT, { recursive: true })
  const rows: Row[] = []
  const base: Record<string, unknown>[] = []
  for (const [i, c] of CVS.entries()) {
    const t0 = Date.now()
    let cv: CV, sourceText: string, extras = EMPTY_EXTRAS
    try {
      const ext = await extractTextFromFile(path.join(CV_DIR, c.file), path.extname(c.file))
      sourceText = ext.text
      const r = await runCvPipeline(sourceText, { now: NOW })
      cv = r.cv
      // la versión ATS base (lo que la persona ya tiene optimizado): se arma una vez por CV, como en la app
      const g = await generateAts(cv, { sourceText, now: NOW })
      extras = g.extras
      const [{ pdf }, docx] = await Promise.all([renderAtsPdf(g.doc), renderAtsDocx(g.doc)])
      const expected = atsToText(g.doc)
      const eff = withExtras(cv, g.extras)
      const reps = await Promise.all([
        verifyAtsFile({ file: Buffer.from(pdf), fileName: atsFileName(g.doc, "pdf"), cv: eff, expectedText: expected, source: sourceText }),
        verifyAtsFile({ file: Buffer.from(docx), fileName: atsFileName(g.doc, "docx"), cv: eff, expectedText: expected, source: sourceText }),
      ])
      const view = combineReports(reps)
      const failed = reps.map((r) => r.rules.filter((x) => x.status === "fail").map((x) => `${x.id}(${x.weight}) ${x.title}: ${x.detail}`.slice(0, 200)))
      const b64 = Buffer.from(pdf).toString("base64").length + Buffer.from(docx).toString("base64").length
      // lo que se guarda en el navegador debe leerse igual y caber (cuota típica de localStorage: ~5 MB)
      const local = { generatedAt: NOW.toISOString(), cvStamp: cvStamp(cv), pdf: { name: "a.pdf", base64: Buffer.from(pdf).toString("base64") }, docx: { name: "a.docx", base64: Buffer.from(docx).toString("base64") }, pages: 1, view }
      const roundtrip = !!parseLocalVersion(JSON.parse(JSON.stringify(local)))
      base.push({ cv: c.key, kind: c.kind, ok: true, ms: Date.now() - t0, extractedChars: sourceText.length, jobs: cv.experience.length, atsPercent: view.percent, rawPercent: reps.map((r) => r.rawPercent), failed, label: view.label, base64Chars: b64, storageRoundtrip: roundtrip, fitsInStorage: b64 < 4_500_000 })
      console.log("BASE", base[base.length - 1])
    } catch (e) {
      base.push({ cv: c.key, kind: c.kind, ok: false, error: (e as Error).message.slice(0, 120) })
      console.log("BASE FALLÓ", base[base.length - 1])
      continue
    }

    for (const o of offersFor(i)) {
      const parsed = offerSchema.safeParse(o.offer)
      if (!parsed.success) { rows.push({ cv: c.key, kind: c.kind, offer: o.id, cls: o.class, score: 0, error: "oferta no válida" }); continue }
      const offer: Offer = parsed.data
      const t1 = Date.now()
      try {
        // ── igual que la acción `tailor` de /api/ats
        const { cv: ordered, report } = tailorCv(cv, offer)
        let tailored = ordered
        const s = await generateSummary(ordered, detectLang(ordered).lang, { focus: offer.title, now: NOW })
        if (s.summary) tailored = { ...ordered, summary: s.summary }
        const g = await generateAts(tailored, { sourceText, extras, ai: true, now: NOW })
        const eff = withExtras(tailored, g.extras)
        const expected = atsToText(g.doc)
        const [{ pdf }, docx] = await Promise.all([renderAtsPdf(g.doc), renderAtsDocx(g.doc)])
        const reps = await Promise.all([
          verifyAtsFile({ file: Buffer.from(pdf), fileName: atsFileName(g.doc, "pdf"), cv: eff, expectedText: expected, source: sourceText }),
          verifyAtsFile({ file: Buffer.from(docx), fileName: atsFileName(g.doc, "docx"), cv: eff, expectedText: expected, source: sourceText }),
        ])
        const view = combineReports(reps)
        // ── integridad: nada inventado ni perdido
        const issues = checkIntegrity(cv, tailored)
        const skillsKept = sameMultiset(cv.skills.flatMap((x) => x.items), tailored.skills.flatMap((x) => x.items))
        const bulletsKept = cv.experience.every((e, k) => sameMultiset(e.bullets, tailored.experience[k]?.bullets ?? []))
        const summaryChanged = tailored.summary !== cv.summary
        // misma base que usa el motor para su propia verificación: el CV + los años de experiencia calculados de las fechas (el único dato nuevo permitido)
        const guard = `${cvCorpus({ ...cv, sectionOrder: undefined })}\n${summaryFacts(cv, NOW).yearsOfExperience ?? ""}`
        const sv = !summaryChanged || !tailored.summary ? null : verifyNoInvention(guard, tailored.summary)
        const summaryOk = !sv || sv.ok
        // el resumen del archivo debe empezar por el del CV (o por el nuevo ya verificado): nunca a mitad de frase
        const docText = expected.replace(/\s+/g, " ")
        const summaryHead = (tailored.summary ?? "").replace(/\s+/g, " ").trim().slice(0, 40)
        const summaryIntact = !summaryHead || docText.includes(summaryHead)
        const integrity = summaryIntact && issues.length === 0 && skillsKept && bulletsKept && summaryOk
        // ── encaje con la oferta
        const before = computeFit(cv, offer, { now: NOW })
        const after = computeFit(tailored, offer, { now: NOW })
        const score = integrity ? Math.round(0.5 * view.percent + 0.5 * after.overall) : 0
        rows.push({
          cv: c.key, kind: c.kind, offer: o.id, cls: o.class, offerLang: o.lang,
          atsPercent: view.percent, meets90: view.percent >= 90, fitBefore: before.overall, fitAfter: after.overall, fitDelta: after.overall - before.overall,
          lexBefore: lexicalCoverage(cv, offer), lexAfter: lexicalCoverage(tailored, offer),
          moved: report, summaryAdapted: summaryChanged, summaryReason: s.summary ? null : s.reason ?? "n/d",
          integrity, integrityIssues: issues.map((x) => x.field), summaryIntact, summaryText: tailored.summary ?? null, summaryViolations: sv?.violations.map((v) => `${v.kind}:${v.value}`) ?? [], tailoredFailed: reps.map((r) => r.rules.filter((x) => x.status === "fail").map((x) => `${x.id}(${x.weight})`)), skillsKept, bulletsKept, summaryOk, score, ms: Date.now() - t1,
        })
      } catch (e) {
        rows.push({ cv: c.key, kind: c.kind, offer: o.id, cls: o.class, score: 0, error: (e as Error).message.slice(0, 120), ms: Date.now() - t1 })
      }
      console.log(`${rows.length}/50`, JSON.stringify({ cv: c.key, offer: o.id, ats: rows[rows.length - 1].atsPercent, fit: rows[rows.length - 1].fitAfter, score: rows[rows.length - 1].score }))
      writeFileSync(path.join(OUT, "tailor-rows.json"), JSON.stringify({ model: process.env.OLLAMA_MODEL, base, rows }, null, 2))
    }
  }
  const ranked = rows.map((r) => r.score).sort((a, b) => a - b)
  for (const r of rows) r.percentile = Math.round((ranked.filter((x) => x < r.score).length / Math.max(1, ranked.length)) * 100)
  writeFileSync(path.join(OUT, "tailor-rows.json"), JSON.stringify({ model: process.env.OLLAMA_MODEL, base, rows }, null, 2))
  void pct
}, 3 * 60 * 60_000)
