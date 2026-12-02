import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { it } from "vitest"
import { POST } from "@/app/api/ats/route"
import { computeFit } from "@/lib/analysis/fit"
import { detectLang } from "@/lib/ats/lang"
import { generateSummary, summaryFacts } from "@/lib/ats/summary"
import { tailorCv } from "@/lib/ats/tailor"
import { runCvPipeline } from "@/lib/cv/pipeline"
import { extractTextFromFile } from "@/lib/extract"
import { fitSummary } from "@/lib/jobs/fit-summary"
import { CONFIRMED_CATEGORY } from "@/lib/offer/adapt-diff"
import { checkIntegrity } from "@/lib/rebuild/build"
import { cvCorpus, verifyNoInvention } from "@/lib/rewrite/verify"
import { cvSchema, type CV } from "@/lib/schemas/cv"
import { offerSchema, type Offer } from "@/lib/schemas/offer"

/**
 * Plan de pruebas de la adaptación de punta a punta (1-dic-2026), Ollama real. 10 CV × 5 ofertas = 50 pruebas, las MISMAS del banco del 30-nov, para comparar:
 *   · ANTES = motor del 30-nov: orden por palabras + una sola versión del resumen siempre aplicada (el formato ATS se toma del archivo nuevo: el orden y el resumen no lo cambian de forma apreciable).
 *   · AHORA = el motor actual vía la ruta real `/api/ats` (acción `tailor`): orden por palabras + significado, resumen probado (2 versiones medidas), PDF y Word reales verificados.
 *   · AHORA + CONFIRMA = lo mismo si la persona confirma TODAS las habilidades de la oferta que su CV no muestra (cota superior: supone que de verdad las ha hecho).
 * Puntaje por prueba: 0 si algo se inventó o se perdió; si no, 50 % formato ATS + 50 % encaje (`computeFit`). Clasificación: A+ ≥ 90 · A 80–89 · B 70–79 · C 60–69 · D < 60.
 * Los datos personales no se guardan en el repositorio: el detalle va a BENCH_OUT.
 */
const CV_DIR = process.env.BENCH_CV_DIR ?? "Pruebas VC"
const OUT = process.env.BENCH_OUT ?? "/tmp/bench-adapt"
const CACHE = process.env.BENCH_CV_CACHE // carpeta con cv1.json…cv5.json ya leídos (se evita volver a leerlos con el modelo)
const OFFERS = JSON.parse(readFileSync(process.env.BENCH_OFFERS ?? "/tmp/offers-15.json", "utf8")) as { id: string; class: "product" | "ux" | "ui"; title: string; offer: unknown }[]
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
function offersFor(i: number) {
  const p = byClass("product"), u = byClass("ux"), ui = byClass("ui")
  return [p[(2 * i) % p.length], p[(2 * i + 1) % p.length], u[(2 * i + 1) % u.length], u[(2 * i + 2) % u.length], ui[i % ui.length]]
}
const sameMultiset = (a: string[], b: string[]) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())
const grade = (s: number) => (s >= 90 ? "A+" : s >= 80 ? "A" : s >= 70 ? "B" : s >= 60 ? "C" : "D")
const req = (body: unknown) => new Request("http://x/api/ats", { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } })

function integrityOf(cv: CV, tailored: CV, now: Date): { ok: boolean; why: string[] } {
  const issues = checkIntegrity(cv, tailored)
  const skillsKept = sameMultiset(cv.skills.flatMap((x) => x.items), tailored.skills.flatMap((x) => x.items))
  const bulletsKept = cv.experience.every((e, k) => sameMultiset(e.bullets, tailored.experience[k]?.bullets ?? []))
  const changed = tailored.summary !== cv.summary
  const guard = `${cvCorpus({ ...cv, sectionOrder: undefined })}\n${summaryFacts(cv, now).yearsOfExperience ?? ""}`
  const sv = !changed || !tailored.summary ? null : verifyNoInvention(guard, tailored.summary)
  const why = [...issues.map((x) => `integridad:${x.field}`), ...(skillsKept ? [] : ["habilidades distintas"]), ...(bulletsKept ? [] : ["logros distintos"]), ...(sv && !sv.ok ? sv.violations.map((v) => `resumen:${v.kind}:${v.value}`) : [])]
  return { ok: why.length === 0, why }
}

type Row = { cv: string; kind: string; offer: string; cls: string; fitBefore?: number; atsPercent?: number; old?: { fit: number; score: number; integrity: boolean }; now?: { fit: number; score: number; integrity: boolean; why?: string[]; summaryOffered: boolean; ms: number; semantic?: boolean }; confirm?: { fit: number; score: number; n: number }; error?: string }

it("adaptación de punta a punta (50 pruebas)", { timeout: 4 * 60 * 60_000 }, async () => {
  mkdirSync(OUT, { recursive: true })
  const rows: Row[] = []
  for (const [i, c] of CVS.entries()) {
    let cv: CV
    const cached = CACHE && existsSync(path.join(CACHE, `cv${i + 1}.json`)) && i < 5 ? path.join(CACHE, `cv${i + 1}.json`) : null
    try {
      if (cached) cv = cvSchema.parse(JSON.parse(readFileSync(cached, "utf8")))
      else {
        const own = path.join(OUT, "cv-cache", `${c.key}.json`)
        if (existsSync(own)) cv = cvSchema.parse(JSON.parse(readFileSync(own, "utf8")))
        else {
          const ext = await extractTextFromFile(path.join(CV_DIR, c.file), path.extname(c.file))
          cv = (await runCvPipeline(ext.text, { now: NOW })).cv
          mkdirSync(path.dirname(own), { recursive: true })
          writeFileSync(own, JSON.stringify(cv))
        }
      }
    } catch (e) {
      console.log("CV FALLÓ", c.key, (e as Error).message.slice(0, 100))
      continue
    }
    for (const o of offersFor(i)) {
      const parsed = offerSchema.safeParse(o.offer)
      const row: Row = { cv: c.key, kind: c.kind, offer: o.id, cls: o.class }
      rows.push(row)
      if (!parsed.success) { row.error = "oferta no válida"; continue }
      const offer: Offer = parsed.data
      try {
        const t0 = Date.now()
        const before = computeFit(cv, offer, { now: NOW }).overall
        row.fitBefore = before
        // AHORA: la ruta real
        const res = await POST(req({ action: "tailor", cv, offer, adaptSummary: true }))
        const j = (await res.json()) as { cv: CV; percent: number; error?: string }
        if (!res.ok) throw new Error(j.error ?? "tailor falló")
        const nowFit = computeFit(j.cv, offer, { now: NOW }).overall
        // El motor usa el reloj real (años de experiencia desde las fechas): la comprobación independiente usa el mismo día.
        const nowI = integrityOf(cv, j.cv, new Date())
        const nowInt = nowI.ok
        row.atsPercent = j.percent
        row.now = { fit: nowFit, integrity: nowInt, why: nowI.why, score: nowInt ? Math.round(0.5 * j.percent + 0.5 * nowFit) : 0, summaryOffered: j.cv.summary !== cv.summary, ms: Date.now() - t0 }
        // ANTES: motor del 30-nov
        const ordered = tailorCv(cv, offer).cv
        const s = await generateSummary(ordered, detectLang(ordered).lang, { focus: offer.title, now: NOW })
        const oldCv = s.summary ? { ...ordered, summary: s.summary } : ordered
        const oldFit = computeFit(oldCv, offer, { now: NOW }).overall
        const oldInt = integrityOf(cv, oldCv, NOW).ok
        row.old = { fit: oldFit, integrity: oldInt, score: oldInt ? Math.round(0.5 * j.percent + 0.5 * oldFit) : 0 }
        // AHORA + CONFIRMA (cota superior)
        const conf = fitSummary(j.cv, offer).confirmable ?? []
        const withConf = cvSchema.parse({ ...j.cv, skills: [...j.cv.skills, ...(conf.length ? [{ category: CONFIRMED_CATEGORY, items: conf }] : [])] })
        const confFit = computeFit(withConf, offer, { now: NOW }).overall
        row.confirm = { fit: confFit, n: conf.length, score: nowInt ? Math.round(0.5 * j.percent + 0.5 * confFit) : 0 }
      } catch (e) {
        row.error = (e as Error).message.slice(0, 120)
      }
      console.log(`E2E ${rows.length}/50`, JSON.stringify({ cv: c.key, offer: o.id, base: row.fitBefore?.toFixed(0), antes: row.old?.score, ahora: row.now?.score, confirma: row.confirm?.score, err: row.error }))
      writeFileSync(path.join(OUT, "adapt-rows.json"), JSON.stringify({ model: process.env.OLLAMA_MODEL, rows }, null, 2))
    }
  }
  const ok = rows.filter((r) => r.now && r.old && r.confirm)
  const stat = (name: string, f: (r: Row) => number) => {
    const xs = ok.map(f).sort((a, b) => a - b)
    const q = (p: number) => xs[Math.min(xs.length - 1, Math.floor((xs.length - 1) * p))]
    const g = (t: number) => xs.filter((x) => x >= t).length
    console.log(`E2E TABLA ${name}: n=${xs.length} · media ${(xs.reduce((a, b) => a + b, 0) / xs.length).toFixed(1)} · p10 ${q(0.1)} · p25 ${q(0.25)} · mediana ${q(0.5)} · p75 ${q(0.75)} · p90 ${q(0.9)} · ≥80 ${g(80)} · ≥90 ${g(90)} · A+ ${g(90)} A ${g(80) - g(90)} B ${g(70) - g(80)} C ${g(60) - g(70)} D ${xs.length - g(60)}`)
  }
  stat("puntaje ANTES", (r) => r.old!.score)
  stat("puntaje AHORA", (r) => r.now!.score)
  stat("puntaje AHORA+CONFIRMA", (r) => r.confirm!.score)
  stat("encaje base", (r) => Math.round(r.fitBefore!))
  stat("encaje ANTES", (r) => Math.round(r.old!.fit))
  stat("encaje AHORA", (r) => Math.round(r.now!.fit))
  stat("encaje AHORA+CONFIRMA", (r) => Math.round(r.confirm!.fit))
  for (const r of ok.filter((x) => !x.now!.integrity)) console.log(`E2E FALLA ${r.cv} ${r.offer}: ${(r.now!.why ?? []).join(", ")}`)
  console.log(`E2E INTEGRIDAD antes ${ok.filter((r) => r.old!.integrity).length}/${ok.length} · ahora ${ok.filter((r) => r.now!.integrity).length}/${ok.length} · formato ATS ≥ 90: ${ok.filter((r) => (r.atsPercent ?? 0) >= 90).length}/${ok.length} · resumen ofrecido ahora ${ok.filter((r) => r.now!.summaryOffered).length}/${ok.length} · errores ${rows.filter((r) => r.error).length}`)
  console.log(`E2E TIEMPO mediana por adaptación (ahora): ${[...ok.map((r) => r.now!.ms)].sort((a, b) => a - b)[Math.floor(ok.length / 2)] / 1000} s`)
  for (const kind of ["diseño", "adyacente"] as const) {
    const k = ok.filter((r) => r.kind === kind)
    console.log(`E2E POR TIPO ${kind}: n=${k.length} · puntaje antes ${(k.reduce((a, r) => a + r.old!.score, 0) / k.length).toFixed(1)} · ahora ${(k.reduce((a, r) => a + r.now!.score, 0) / k.length).toFixed(1)}`)
  }
  for (const cls of ["product", "ux", "ui"] as const) {
    const k = ok.filter((r) => r.cls === cls)
    console.log(`E2E POR OFERTA ${cls}: n=${k.length} · puntaje antes ${(k.reduce((a, r) => a + r.old!.score, 0) / k.length).toFixed(1)} · ahora ${(k.reduce((a, r) => a + r.now!.score, 0) / k.length).toFixed(1)}`)
  }
  void grade
})
