import path from "node:path"
import { NextResponse } from "next/server"
import { atsFileName } from "@/lib/ats/filename"
import { renderAtsDocx } from "@/lib/ats/docx"
import { withWarmBrowser } from "@/lib/ats/pdf"
import { extractExtras, atsExtrasSchema, regroundExtras, EMPTY_EXTRAS, type AtsExtras } from "@/lib/ats/enrich"
import { parseDesign, type AtsDesign } from "@/lib/ats/design"
import { generateAts } from "@/lib/ats/generate"
import { pickBestSummary, type SummaryPick } from "@/lib/ats/summary-pick"
import { detectLang } from "@/lib/ats/lang"
import { termsIn, contentKeys } from "@/lib/keywords"
import { buildTerms } from "@/lib/match/terms"
import { adviseTopic } from "@/lib/ats/topic-advice"
import { ADJUSTMENT_IDS, type AdjustmentId } from "@/lib/ats/model"
import { applyRewrites, proposeRewrites, type Rewrite } from "@/lib/ats/rewrites"
import { detectAdjustments } from "@/lib/ats/adjustments"
import { buildAtsDoc, withExtras } from "@/lib/ats/model"
import { renderAtsFiles, renderPdfFit } from "@/lib/ats/render"
import { SAMPLE_CV } from "@/lib/ats/sample-cv"
import { atsToText } from "@/lib/ats/text"
import { combineReports, verifyAtsFile } from "@/lib/ats/verify"
import { PdfError } from "@/lib/pdf/render"
import { tailorCvHybrid } from "@/lib/ats/tailor-semantic"
import { lexicalCoverage } from "@/lib/match/engine"
import { summarizeFindings } from "@/lib/ats/findings"
import { cvSchema, type CV } from "@/lib/schemas/cv"
import { offerSchema, type Offer } from "@/lib/schemas/offer"
import { STORED_ID_RE } from "@/lib/uploads"
import { getUploadStore } from "@/lib/upload-store"
import { getCurrentUser } from "@/lib/auth/session"
import { getAtsVersion, saveAtsVersion } from "@/lib/cv-store/store"
import { savedInfo } from "@/lib/ats/saved"
import { withDb } from "@/lib/db/resilient"

/** Tiempo máximo de la función en Vercel (s): la IA local tarda minutos en leer un CV; con el tope por defecto se cortaría a mitad. */
export const maxDuration = 300

const MAX_B64 = 8_000_000
const MAX_SOURCE = 60_000

/** El CV ATS para UNA oferta: ordena según la oferta (sin inventar), adapta el resumen con IA local si se pidió (verificado contra el CV), arma el PDF y el Word, los verifica y devuelve el porcentaje. `onStage` informa el paso real. */
async function tailorPayload(
  cv: CV,
  offer: Offer,
  o: { design: AtsDesign; sourceText?: string; prior?: AtsExtras; adaptSummary: boolean; signal: AbortSignal; onStage?: (i: 0 | 1 | 2) => void },
) {
  o.onStage?.(0)
  // Orden por palabras + significado (bge-m3 local); sin embeddings, solo por palabras. Solo reordena.
  const { cv: ordered, report } = await tailorCvHybrid(cv, offer, { signal: o.signal, alpha: 0.4 })
  // Resumen orientado a la oferta, en el idioma del CV (no el de la oferta: el resto del CV no se traduce) (IA local, verificado contra el CV: si no pasa o no hay IA, se conserva el resumen validado).
  let tailored = ordered
  let summaryReason: string | null = null
  let summaryViolations: string[] = []
  let pick: SummaryPick | null = null
  if (o.adaptSummary) {
    o.onStage?.(1)
    pick = await pickBestSummary(ordered, offer, detectLang(ordered).lang, { signal: o.signal })
    if (pick.summary) tailored = { ...ordered, summary: pick.summary }
    else {
      summaryReason = pick.reason ?? "no-disponible"
      summaryViolations = []
    }
  }
  o.onStage?.(2)
  const terms = buildTerms(offer).map((t) => ({ key: contentKeys(t.text).join(" "), text: t.text })).filter((t) => t.key)
  const summaryHits = tailored.summary ? termsIn(tailored.summary, terms).map((t) => t.text).slice(0, 6) : []
  // Sin lectura profunda ya hecha no se repite aquí (es lenta): se arma con lo validado, que ya es la base correcta.
  const g = await generateAts(tailored, { design: o.design, sourceText: o.sourceText, extras: o.prior, ai: !!o.prior, signal: o.signal })
  const effective = withExtras(tailored, g.extras)
  const expectedText = atsToText(g.doc, o.design.bullet)
  const { pdf, pages, docx, layout } = await renderAtsFiles(g.doc, o.design)
  const reports = await Promise.all([
    verifyAtsFile({ file: Buffer.from(pdf), fileName: atsFileName(g.doc, "pdf"), cv: effective, expectedText, source: o.sourceText }),
    verifyAtsFile({ file: Buffer.from(docx), fileName: atsFileName(g.doc, "docx"), cv: effective, expectedText, source: o.sourceText }),
  ])
  const view = combineReports(reports)
  return {
    cv: effective,
    percent: view.percent,
    label: view.label,
    labelText: view.labelText,
    meets90: view.percent >= 90,
    groups: view.groups,
    coverage: lexicalCoverage(effective, offer),
    moved: report,
    summary: { adapted: tailored.summary !== cv.summary, text: tailored.summary ?? null, reason: summaryReason, violations: summaryViolations, hits: summaryHits, ...(pick ? { baseline: pick.baseline, score: pick.score, tried: pick.tried.map((t) => ({ mode: t.mode, score: t.score === null ? null : Math.round(t.score) })) } : {}) },
    pages,
    layout,
    pdf: Buffer.from(pdf).toString("base64"),
    docx: Buffer.from(docx).toString("base64"),
    pdfName: atsFileName(g.doc, "pdf"),
    docxName: atsFileName(g.doc, "docx"),
  }
}

/**
 * Versión ATS del CV. Body `{ action, cv, ... }`:
 *  - `generate` → NDJSON: `{t:"stage", i}` (avance real: 0 ordenar, 1 resumen con IA local si hace falta, 2 armar archivos),
 *    `{t:"result", summary, summaryReason, warnings, pages, pdf, docx, pdfName, docxName}` (archivos en base64) o `{t:"error", error}`.
 *  - `original` (`{ cv, fileId, fileName, sourceText?, stream? }`) → la afinidad del archivo ORIGINAL y los puntos que no cumple; con `stream: true`, NDJSON con `{t:"stage", i}` (0 leer, 1 reglas) y `{t:"result", …}`.
 *  - `saved` → `{ saved }`: la última versión ATS guardada en la cuenta (sin el documento); `render-saved` → los archivos de esa versión vueltos a armar (base64).
 *  - `verify` (`{ cv, summary?, pdf, docx, cvValidatedAt? }` en base64; con `cvValidatedAt` guarda la versión en la cuenta) → `{ percent, label, labelText, validated, groups, formats, disclaimer }`, sin el detalle de reglas.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { action?: unknown; cv?: unknown; summary?: unknown; sourceText?: unknown; extras?: unknown; pdf?: unknown; docx?: unknown; cvValidatedAt?: unknown; files?: unknown; plain?: unknown } | null
  // El diseño que la persona eligió en Ajustes (PDF y Word); lo que falte o no sea válido vuelve al de siempre.
  const design = parseDesign((body as { design?: unknown } | null)?.design)
  // Vista previa del diseño (Ajustes): el PDF REAL con el diseño elegido y el CV de la persona (o uno de ejemplo), sin IA ni verificación, para mostrarlo en pantalla.
  if (body?.action === "preview") {
    const mine = cvSchema.safeParse(body.cv)
    const cvForPreview = mine.success ? mine.data : SAMPLE_CV
    try {
      const doc = buildAtsDoc(cvForPreview, { headings: design.headings, groupRoles: design.groupRoles === "on", datesAbove: design.roleDates === "above", pipeRoles: design.roleFormat === "pipes" })
      // Con el navegador ya abierto (vista previa en vivo); el Word solo si se pide (`files`: el botón «Descargar»).
      const r = await withWarmBrowser((browser) => renderPdfFit(doc, design, browser))
      const docx = body.files === true ? await renderAtsDocx(doc, r.design) : null
      return NextResponse.json(
        { pdf: Buffer.from(r.pdf).toString("base64"), pdfName: atsFileName(doc, "pdf"), docx: docx ? Buffer.from(docx).toString("base64") : undefined, docxName: atsFileName(doc, "docx"), pages: r.pages, layout: r.layout, sample: !mine.success },
        { headers: { "Cache-Control": "no-store" } },
      )
    } catch (e) {
      return NextResponse.json({ error: e instanceof PdfError ? e.message : "No se pudo preparar la vista previa." }, { status: 500 })
    }
  }

  // La última versión ATS guardada en la cuenta (sin el documento: solo lo que la pantalla muestra) y, al descargar, sus archivos vueltos a armar a partir de ese documento (sin IA).
  if (body?.action === "saved" || body?.action === "render-saved") {
    const user = await getCurrentUser()
    if (!user) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 })
    const found = await withDb((db) => getAtsVersion(db, user.id)).catch(() => null)
    if (body.action === "saved") return NextResponse.json({ saved: found?.version ? savedInfo(found.version) : null }, { headers: { "Cache-Control": "no-store" } })
    if (!found?.version) return NextResponse.json({ error: "No hay una versión ATS guardada." }, { status: 404 })
    try {
      // Con `files: true` (descargar) salen el PDF y el Word; sin él (vista previa en vivo) solo el PDF, con el navegador ya abierto.
      if (body.files !== true) {
        const r = await withWarmBrowser((browser) => renderPdfFit(found.version!.doc, design, browser))
        return NextResponse.json({ pdf: Buffer.from(r.pdf).toString("base64"), pdfName: found.version.pdfName, docxName: found.version.docxName, pages: r.pages, layout: r.layout }, { headers: { "Cache-Control": "no-store" } })
      }
      const { pdf, pages, docx } = await renderAtsFiles(found.version.doc, design)
      return NextResponse.json(
        { pdf: Buffer.from(pdf).toString("base64"), docx: Buffer.from(docx).toString("base64"), pdfName: found.version.pdfName, docxName: found.version.docxName, pages },
        { headers: { "Cache-Control": "no-store" } },
      )
    } catch (e) {
      console.error("[ats/render-saved]", e)
      return NextResponse.json({ error: "No se pudo preparar el archivo. Genera la versión ATS de nuevo." }, { status: 500 })
    }
  }

  // «Explícame cómo mejorarlo»: consejo corto de un tópico a partir de las reglas que fallan (nunca recibe el CV).
  if (body?.action === "explain-topic") {
    const b = body as { label?: unknown; issues?: unknown }
    const clip = (x: unknown, n: number) => (typeof x === "string" ? x.slice(0, n) : "")
    const issues = (Array.isArray(b.issues) ? b.issues : []).slice(0, 8).map((i: { title?: unknown; detail?: unknown; fix?: unknown }) => ({ title: clip(i?.title, 200), detail: clip(i?.detail, 300), fix: clip(i?.fix, 300) })).filter((i) => i.title)
    if (!clip(b.label, 40) || !issues.length) return NextResponse.json({ error: "Falta el tópico." }, { status: 400 })
    return NextResponse.json(await adviseTopic({ label: clip(b.label, 40), issues }, request.signal), { headers: { "Cache-Control": "no-store" } })
  }

  const cv = cvSchema.safeParse(body?.cv)
  if (!cv.success) return NextResponse.json({ error: "El CV no es válido o está incompleto." }, { status: 400 })

  // Lectura profunda sola (sin archivos): se lanza al subir el CV; el resultado se guarda en el navegador y «generate» lo reutiliza.
  if (body?.action === "read") {
    const sourceText = typeof body.sourceText === "string" ? body.sourceText.slice(0, MAX_SOURCE) : undefined
    const r = await extractExtras(cv.data, sourceText, { signal: request.signal })
    return NextResponse.json({ extras: r.reason ? null : r.extras }, { headers: { "Cache-Control": "no-store" } })
  }

  // Afinidad del archivo ORIGINAL que subió la persona con el formato ATS (mismo verificador que la versión generada; solo PDF y Word con texto).
  if (body?.action === "original") {
    const fileId = typeof (body as { fileId?: unknown }).fileId === "string" ? ((body as { fileId?: string }).fileId as string) : ""
    if (!STORED_ID_RE.test(fileId)) return NextResponse.json({ error: "Identificador de archivo inválido." }, { status: 400 })
    const ext = path.extname(fileId).toLowerCase()
    if (ext !== ".pdf" && ext !== ".docx") return NextResponse.json({ percent: null, reason: "format" }, { headers: { "Cache-Control": "no-store" } })
    const file = await getUploadStore().get((await getCurrentUser().catch(() => null))?.id ?? "bench", fileId).catch(() => null)
    if (!file) return NextResponse.json({ error: "No encontramos el archivo subido." }, { status: 404 })
    const name = typeof (body as { fileName?: unknown }).fileName === "string" ? ((body as { fileName?: string }).fileName as string).slice(0, 200) : fileId
    const source = typeof body.sourceText === "string" ? body.sourceText.slice(0, MAX_SOURCE) : undefined
    // Con `stream: true` (la pantalla «Optimizar para ATS») el avance sale por etapas REALES: 0 = leer el archivo, 1 = comprobar las reglas (NDJSON, como `generate`).
    if ((body as { stream?: unknown }).stream === true) {
      const enc = new TextEncoder()
      const out = new ReadableStream({
        async start(controller) {
          const send = (o: unknown) => {
            try {
              controller.enqueue(enc.encode(JSON.stringify(o) + "\n"))
            } catch {
              /* el cliente cerró la conexión */
            }
          }
          try {
            const report = await verifyAtsFile({ file, fileName: name, cv: cv.data, source }, (i) => send({ t: "stage", i }))
            send({ t: "result", percent: report.percent, label: report.label, labelText: report.labelText, findings: summarizeFindings(report.rules) })
          } catch (e) {
            console.error("[ats/original]", e)
            send({ t: "result", percent: null, reason: "unreadable" })
          } finally {
            try {
              controller.close()
            } catch {
              /* ya cerrado */
            }
          }
        },
      })
      return new Response(out, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } })
    }
    try {
      const report = await verifyAtsFile({ file, fileName: name, cv: cv.data, source })
      // Además del porcentaje, los puntos de formato que no cumple el archivo (del verificador, sin IA): alimentan «Lo que le falta a tu CV».
      return NextResponse.json({ percent: report.percent, label: report.label, labelText: report.labelText, findings: summarizeFindings(report.rules) }, { headers: { "Cache-Control": "no-store" } })
    } catch (e) {
      console.error("[ats/original]", e)
      return NextResponse.json({ percent: null, reason: "unreadable" }, { headers: { "Cache-Control": "no-store" } })
    }
  }

  // El CV de la persona con el diseño actual, para la vista previa en vivo y la descarga de la pantalla de resultado: `plain` = el CV tal cual (sin resumen de la IA ni lectura profunda); si no, el optimizado (con lo que
  // devolvió la generación: resumen y lectura profunda, esta última vuelta a comprobar contra el texto original). `files: true` agrega el Word. El diseño NO se toca (docs/REGLAS-DISENO-ATS.md).
  if (body?.action === "render-doc") {
    const source = typeof body.sourceText === "string" ? body.sourceText.slice(0, MAX_SOURCE) : undefined
    const plain = body.plain === true
    const parsed = atsExtrasSchema.safeParse(body.extras)
    const extras: AtsExtras = !plain && parsed.success && source ? regroundExtras(parsed.data, source) : EMPTY_EXTRAS
    const summary = !plain && typeof body.summary === "string" && body.summary.trim() ? body.summary.slice(0, 1200) : undefined
    // Los ajustes que la persona rechazó (o todos, si es el CV «original»): ese contenido queda tal como venía.
    const rejected = Array.isArray((body as { skip?: unknown }).skip) ? ((body as { skip: unknown[] }).skip.filter((x): x is AdjustmentId => (ADJUSTMENT_IDS as readonly unknown[]).includes(x))) : []
    const skip = new Set<AdjustmentId>(plain ? ADJUSTMENT_IDS : rejected)
    // Redacción con IA aceptada por la persona (cada una se vuelve a verificar aquí; el CV «original» nunca la lleva).
    const rewrites: Rewrite[] = !plain && Array.isArray((body as { rewrites?: unknown }).rewrites) ? (body as { rewrites: { before?: unknown; after?: unknown }[] }).rewrites.slice(0, 20).flatMap((r) => (typeof r?.before === "string" && typeof r?.after === "string" ? [{ before: r.before.slice(0, 600), after: r.after.slice(0, 600) }] : [])) : []
    try {
      const doc = buildAtsDoc(applyRewrites(cv.data, rewrites), { summary, extras, headings: design.headings, groupRoles: design.groupRoles === "on", datesAbove: design.roleDates === "above", pipeRoles: design.roleFormat === "pipes", skip })
      const r = await withWarmBrowser((browser) => renderPdfFit(doc, design, browser))
      const docx = body.files === true ? await renderAtsDocx(doc, r.design) : null
      return NextResponse.json(
        { pdf: Buffer.from(r.pdf).toString("base64"), pdfName: atsFileName(doc, "pdf"), docx: docx ? Buffer.from(docx).toString("base64") : undefined, docxName: atsFileName(doc, "docx"), pages: r.pages, layout: r.layout },
        { headers: { "Cache-Control": "no-store" } },
      )
    } catch (e) {
      console.error("[ats/render-doc]", e)
      return NextResponse.json({ error: "No se pudo preparar la vista previa." }, { status: 500 })
    }
  }

  // Los ajustes que la persona puede aceptar o rechazar: solo los que cambian algo en este CV, con un antes y un después reales.
  if (body?.action === "adjustments") {
    const source = typeof body.sourceText === "string" ? body.sourceText.slice(0, MAX_SOURCE) : undefined
    const parsed = atsExtrasSchema.safeParse(body.extras)
    const extras: AtsExtras = parsed.success && source ? regroundExtras(parsed.data, source) : EMPTY_EXTRAS
    const summary = typeof body.summary === "string" && body.summary.trim() ? body.summary.slice(0, 1200) : undefined
    return NextResponse.json({ adjustments: detectAdjustments({ cv: cv.data, extras, summary, headings: design.headings, groupRoles: design.groupRoles === "on", datesAbove: design.roleDates === "above", pipeRoles: design.roleFormat === "pipes" }) }, { headers: { "Cache-Control": "no-store" } })
  }

  // Viñetas con fórmulas débiles («Responsable de…») que la IA local propone escribir con un verbo de acción; la persona acepta o rechaza cada una.
  if (body?.action === "propose-rewrites") {
    return NextResponse.json({ rewrites: await proposeRewrites(cv.data, request.signal) }, { headers: { "Cache-Control": "no-store" } })
  }

  if (body?.action === "verify") {
    const b64 = (x: unknown) => (typeof x === "string" && x.length > 0 && x.length < MAX_B64 ? Buffer.from(x, "base64") : null)
    const pdf = b64(body.pdf)
    const docx = b64(body.docx)
    if (!pdf || !docx) return NextResponse.json({ error: "Faltan los archivos a verificar." }, { status: 400 })
    const summary = typeof body.summary === "string" && body.summary.trim() ? body.summary.slice(0, 1200) : undefined
    const source = typeof body.sourceText === "string" ? body.sourceText.slice(0, MAX_SOURCE) : undefined
    // Los extras vienen del cliente: se vuelven a comprobar contra el texto original antes de usarlos.
    const parsed = atsExtrasSchema.safeParse(body.extras)
    const extras: AtsExtras = parsed.success && source ? regroundExtras(parsed.data, source) : EMPTY_EXTRAS
    try {
      const doc = buildAtsDoc(cv.data, { summary, extras, headings: design.headings, groupRoles: design.groupRoles === "on", datesAbove: design.roleDates === "above", pipeRoles: design.roleFormat === "pipes" })
      const effective = withExtras(cv.data, extras)
      const expectedText = atsToText(doc, design.bullet)
      const reports = await Promise.all([
        verifyAtsFile({ file: pdf, fileName: atsFileName(doc, "pdf"), cv: effective, expectedText, source }),
        verifyAtsFile({ file: docx, fileName: atsFileName(doc, "docx"), cv: effective, expectedText, source }),
      ])
      const view = combineReports(reports)
      // Se guarda en la cuenta la última versión generada y verificada (datos, nunca los archivos): al volver a entrar la pantalla la muestra sin generar de nuevo. Si falla, no se pierde nada de lo que ve la persona.
      const cvValidatedAt = typeof body.cvValidatedAt === "string" && body.cvValidatedAt.length < 40 ? body.cvValidatedAt : null
      if (cvValidatedAt) {
        const user = await getCurrentUser()
        if (user) {
          await withDb((db) => saveAtsVersion(db, user.id, { generatedAt: new Date().toISOString(), cvValidatedAt, doc, pdfName: atsFileName(doc, "pdf"), docxName: atsFileName(doc, "docx"), pages: reports[0].file.pages ?? 1, view })).catch((e) => console.error("[ats/verify] no se pudo guardar la versión", e))
        }
      }
      return NextResponse.json(view, { headers: { "Cache-Control": "no-store" } })
    } catch (e) {
      console.error("[ats/verify]", e)
      return NextResponse.json({ error: "No se pudo verificar el archivo. Genera la versión ATS de nuevo." }, { status: 500 })
    }
  }

  // CV ATS para UNA oferta: adapta el orden al pedido de la oferta (sin inventar), arma el PDF y el Word, los verifica y devuelve el porcentaje.
  if (body?.action === "tailor") {
    const offer = offerSchema.safeParse((body as { offer?: unknown }).offer)
    if (!offer.success) return NextResponse.json({ error: "La oferta no es válida." }, { status: 400 })
    const sourceText = typeof body.sourceText === "string" ? body.sourceText.slice(0, MAX_SOURCE) : undefined
    const known = atsExtrasSchema.safeParse(body.extras)
    const prior = known.success && sourceText ? regroundExtras(known.data, sourceText) : undefined
    const adaptSummary = (body as { adaptSummary?: unknown }).adaptSummary === true
    const failure = (e: unknown) => {
      if (!(e instanceof PdfError)) console.error("[ats/tailor]", e)
      return e instanceof PdfError ? e.message : "No se pudo crear el CV para esta oferta. Inténtalo de nuevo."
    }
    // Con `stream: true` (la oferta que se adapta en la propia página) el avance sale por etapas REALES (NDJSON): 0 ordenar según la oferta, 1 resumen con IA local (si se pidió), 2 armar y verificar los archivos.
    if ((body as { stream?: unknown }).stream === true) {
      const enc = new TextEncoder()
      const stream = new ReadableStream({
        async start(controller) {
          const send = (o: unknown) => {
            try {
              controller.enqueue(enc.encode(JSON.stringify(o) + "\n"))
            } catch {
              /* el cliente cerró la conexión */
            }
          }
          try {
            send({ t: "result", ...(await tailorPayload(cv.data, offer.data, { design, sourceText, prior, adaptSummary, signal: request.signal, onStage: (i) => send({ t: "stage", i }) })) })
          } catch (e) {
            send({ t: "error", error: failure(e) })
          } finally {
            try {
              controller.close()
            } catch {
              /* ya cerrado */
            }
          }
        },
      })
      return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } })
    }
    try {
      return NextResponse.json(await tailorPayload(cv.data, offer.data, { design, sourceText, prior, adaptSummary, signal: request.signal }), { headers: { "Cache-Control": "no-store" } })
    } catch (e) {
      return NextResponse.json({ error: failure(e) }, { status: 500 })
    }
  }

  if (body?.action !== "generate") return NextResponse.json({ error: "Acción no válida." }, { status: 400 })

  const enc = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      const send = (o: unknown) => {
        try {
          controller.enqueue(enc.encode(JSON.stringify(o) + "\n"))
        } catch {
          /* el cliente cerró la conexión */
        }
      }
      try {
        const sourceText = typeof body?.sourceText === "string" ? body.sourceText.slice(0, MAX_SOURCE) : undefined
        // Si ya se leyó a fondo en esta sesión, el cliente devuelve lo recuperado (se vuelve a comprobar contra el texto) y no se repite la lectura.
        const known = atsExtrasSchema.safeParse(body?.extras)
        const prior = known.success && sourceText ? regroundExtras(known.data, sourceText) : undefined
        const g = await generateAts(cv.data, { design, sourceText, extras: prior, signal: request.signal, onStage: (i) => send({ t: "stage", i }) })
        send({ t: "stage", i: 2 })
        const { pdf, pages, docx, layout } = await renderAtsFiles(g.doc, design)
        send({
          t: "result",
          summary: g.doc.summarySource === "ia" ? (g.doc.sections.find((s) => s.key === "summary")?.blocks[0] as { text?: string } | undefined)?.text ?? null : null,
          summaryFromCv: g.doc.summarySource === "cv",
          summaryReason: g.summary?.reason ?? null,
          warnings: g.doc.warnings.filter((w) => w.code === "title-abbrev" || w.code === "order-kept" || w.code === "summary-cut").map((w) => w.message),
          pages,
          layout,
          extras: g.extras,
          pdf: Buffer.from(pdf).toString("base64"),
          docx: Buffer.from(docx).toString("base64"),
          pdfName: atsFileName(g.doc, "pdf"),
          docxName: atsFileName(g.doc, "docx"),
        })
      } catch (e) {
        if (!(e instanceof PdfError)) console.error("[ats/generate]", e)
        send({ t: "error", error: e instanceof PdfError ? e.message : "No se pudo crear la versión ATS. Inténtalo de nuevo." })
      } finally {
        try {
          controller.close()
        } catch {
          /* ya cerrado */
        }
      }
    },
  })
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } })
}
