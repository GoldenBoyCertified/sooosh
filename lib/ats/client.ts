import { getDesign } from "@/lib/ats/design-store"
import { readNdjson } from "@/lib/util/ndjson"
import type { CV } from "@/lib/schemas/cv"
import type { Findings } from "@/lib/ats/findings"
import type { SavedAtsInfo } from "@/lib/ats/saved"
import type { AtsExtras } from "./enrich"
import type { VerifyView } from "./verify"

/** Cliente de `/api/ats`: genera la versión ATS (con el avance real por etapas), la verifica y guarda los archivos. */
export const ATS_STAGES = ["Leyendo a fondo tu CV y ordenando fechas", "Redactando el resumen", "Armando el PDF y el Word"] as const

export type AtsBundle = {
  pdf: { blob: Blob; name: string; base64: string }
  docx: { blob: Blob; name: string; base64: string }
  pages: number
  /** lo que la lectura profunda recuperó del texto original (se reenvía a verificar) */
  extras: AtsExtras | null
  /** resumen que escribió la IA local (null si el CV ya traía uno o no se generó) */
  summary: string | null
  summaryFromCv: boolean
  summaryReason: string | null
  warnings: string[]
}

/** Los pasos REALES de la revisión del archivo original (los informa el servidor): leerlo y comprobar las reglas. */
export const ORIGINAL_STAGES = ["Leyendo tu archivo", "Comprobando las reglas ATS"] as const

type Ev = { t: "stage"; i: number } | ({ t: "result" } & Record<string, unknown>) | { t: "error"; error: string }

export const toBlob = (b64: string, type: string) => {
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new Blob([bytes], { type })
}
export const PDF = "application/pdf"
export const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

const friendly = (m: string) => (/fetch|network|failed/i.test(m) ? "No se pudo conectar con el servidor. ¿Está la app corriendo?" : m)

/** Lecturas profundas en curso, por CV: «Generar» espera a la que ya empezó al subir el CV en vez de lanzar otra (Ollama es uno solo). */
const inflight = new Map<string, Promise<AtsExtras | null>>()
const keyOf = (cv: CV, sourceText: string) => `${cv.header.fullName}|${sourceText.length}|${sourceText.slice(0, 64)}|${sourceText.slice(-64)}`

/** Pide la lectura profunda sin generar archivos. Devuelve null si no se pudo (sin IA, sin texto, sin conexión): la versión ATS sale igual, sin ese extra. */
export function readExtrasClient(cv: CV, sourceText: string): Promise<AtsExtras | null> {
  const key = keyOf(cv, sourceText)
  const hit = inflight.get(key)
  if (hit) return hit
  const p = fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "read", cv, sourceText }) })
    .then(async (res) => (res.ok ? ((await res.json()) as { extras?: AtsExtras }).extras ?? null : null))
    .catch(() => null)
    .finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

export const pendingExtras = (cv: CV, sourceText: string | undefined): Promise<AtsExtras | null> | undefined => (sourceText ? inflight.get(keyOf(cv, sourceText)) : undefined)

export async function generateAtsClient(cv: CV, sourceText: string | undefined, onStage: (i: number) => void, signal?: AbortSignal, priorExtras?: AtsExtras | null): Promise<AtsBundle> {
  // Si la lectura profunda ya está en curso (se lanzó al subir el CV), se espera a esa en vez de repetirla.
  const waiting = priorExtras ? undefined : pendingExtras(cv, sourceText)
  if (waiting) priorExtras = await waiting
  let res: Response
  try {
    res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "generate", cv, sourceText, extras: priorExtras ?? undefined, design: getDesign() }), signal })
  } catch (e) {
    throw new Error(friendly((e as Error).message))
  }
  if (!res.ok || !res.body) {
    const j = await res.json().catch(() => ({}))
    throw new Error(j.error ?? "No se pudo crear la versión ATS.")
  }
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ""
  let result: Record<string, unknown> | null = null
  const handle = (line: string) => {
    if (!line.trim()) return
    const ev = JSON.parse(line) as Ev
    if (ev.t === "stage") onStage(ev.i)
    else if (ev.t === "error") throw new Error(ev.error)
    else result = ev
  }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf("\n")) >= 0) {
      handle(buf.slice(0, nl))
      buf = buf.slice(nl + 1)
    }
  }
  handle(buf)
  if (!result) throw new Error("La generación terminó sin resultado. Inténtalo de nuevo.")
  const r = result as Record<string, unknown>
  const file = (b64: unknown, name: unknown, type: string) => ({ blob: toBlob(String(b64), type), name: String(name), base64: String(b64) })
  return {
    pdf: file(r.pdf, r.pdfName, PDF),
    docx: file(r.docx, r.docxName, DOCX),
    pages: Number(r.pages) || 1,
    extras: r.extras && typeof r.extras === "object" ? (r.extras as AtsExtras) : null,
    summary: typeof r.summary === "string" ? r.summary : null,
    summaryFromCv: r.summaryFromCv === true,
    summaryReason: typeof r.summaryReason === "string" ? r.summaryReason : null,
    warnings: Array.isArray(r.warnings) ? r.warnings.map(String) : [],
  }
}

export async function verifyAtsClient(cv: CV, sourceText: string | undefined, bundle: AtsBundle, signal?: AbortSignal, cvValidatedAt?: string): Promise<VerifyView> {
  let res: Response
  try {
    res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "verify", design: getDesign(), cv, summary: bundle.summary ?? undefined, sourceText, extras: bundle.extras ?? undefined, pdf: bundle.pdf.base64, docx: bundle.docx.base64, cvValidatedAt }), signal })
  } catch (e) {
    throw new Error(friendly((e as Error).message))
  }
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? "No se pudo verificar la versión ATS.")
  return j as VerifyView
}

/** La última versión ATS guardada en la cuenta (`null` si no hay o no se pudo preguntar). */
export async function savedAtsClient(signal?: AbortSignal): Promise<SavedAtsInfo | null> {
  try {
    const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "saved" }), signal })
    if (!res.ok) return null
    return ((await res.json()) as { saved?: SavedAtsInfo | null }).saved ?? null
  } catch {
    return null
  }
}

/** Los archivos de la versión guardada, vueltos a armar en el servidor a partir de su documento (sin IA). */
export async function renderSavedAtsClient(signal?: AbortSignal): Promise<{ pdf: AtsBundle["pdf"]; docx: AtsBundle["docx"]; pages: number }> {
  let res: Response
  try {
    res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "render-saved", design: getDesign(), files: true }), signal })
  } catch (e) {
    throw new Error(friendly((e as Error).message))
  }
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? "No se pudo preparar el archivo.")
  const file = (b64: unknown, name: unknown, type: string) => ({ blob: toBlob(String(b64), type), name: String(name), base64: String(b64) })
  return { pdf: file(j.pdf, j.pdfName, PDF), docx: file(j.docx, j.docxName, DOCX), pages: Number(j.pages) || 1 }
}

/** Descarga un archivo ya generado (sin volver a pedirlo al servidor). */
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Afinidad del archivo ORIGINAL con el formato ATS (para la etapa de validación). `null` = no se puede medir (otro formato o sin texto). */
export type OriginalAts = { percent: number; label: "listo" | "casi" | "cambios" | "esencial"; labelText: string; /** puntos de formato que no cumple el archivo (solo al pedirlos a la API; no se guardan en el perfil) */ findings?: Findings }
export async function originalAtsClient(cv: CV, fileId: string, fileName: string, sourceText: string | undefined, signal?: AbortSignal): Promise<OriginalAts | null> {
  const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "original", cv, fileId, fileName, sourceText }), signal })
  const j = await res.json().catch(() => ({}))
  if (!res.ok || typeof j.percent !== "number") return null
  return j as OriginalAts
}

/** Igual que `originalAtsClient`, pero informa el avance por etapas reales (`ORIGINAL_STAGES`) mientras el servidor lee y revisa el archivo. */
export async function originalAtsStreamClient(cv: CV, fileId: string, fileName: string, sourceText: string | undefined, onStage: (i: number) => void, signal?: AbortSignal): Promise<OriginalAts | null> {
  const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "original", stream: true, cv, fileId, fileName, sourceText }), signal })
  if (!res.ok) return null
  // Formato no revisable (imagen…): el servidor responde un JSON normal, no un flujo.
  if (!(res.headers.get("content-type") ?? "").includes("ndjson")) {
    const j = await res.json().catch(() => ({}))
    return typeof j.percent === "number" ? (j as OriginalAts) : null
  }
  if (!res.body) return null
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ""
  let result: Record<string, unknown> | null = null
  const handle = (line: string) => {
    if (!line.trim()) return
    const ev = JSON.parse(line) as { t: string; i?: number } & Record<string, unknown>
    if (ev.t === "stage" && typeof ev.i === "number") onStage(ev.i)
    else if (ev.t === "result") result = ev
  }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let nl: number
    while ((nl = buf.indexOf("\n")) >= 0) {
      handle(buf.slice(0, nl))
      buf = buf.slice(nl + 1)
    }
  }
  handle(buf)
  const r = result as Record<string, unknown> | null
  return r && typeof r.percent === "number" ? (r as unknown as OriginalAts) : null
}

/** CV ATS adaptado a UNA oferta (orden pensado para ella, sin inventar), ya verificado. */
export type TailoredAts = {
  cv: CV
  percent: number
  label: "listo" | "casi" | "cambios" | "esencial"
  labelText: string
  /** cumple el 90 % de formato ATS */
  meets90: boolean
  /** cobertura léxica de la oferta (0–100) */
  coverage: number
  moved: { skillsMoved: number; bulletsMoved: number }
  /** el resumen: `adapted` si lo reescribió la IA local para esta oferta; `hits` = lo que pide la oferta y ya dice el resumen; `reason` si se pidió y no se pudo */
  summary: { adapted: boolean; text: string | null; reason: string | null; hits: string[]; /** encaje del CV con su resumen y con el propuesto, y las versiones probadas (`score` null = no pasó la verificación) */ baseline?: number; score?: number | null; tried?: { mode: "terms" | "rewrite" | "facts"; score: number | null }[] }
  pages: number
  /** cómo quedó la paginación (cuántas hojas, qué se pidió y si cupo) */
  layout?: { pages: number; target: "auto" | "one" | "two"; fitted: boolean; compacted: boolean }
  pdf: { blob: Blob; name: string; base64: string }
  docx: { blob: Blob; name: string; base64: string }
}
export async function tailorAtsClient(cv: CV, offer: unknown, sourceText: string | undefined, extras: AtsExtras | null | undefined, signal?: AbortSignal, opts: { adaptSummary?: boolean; /** con esto el avance llega por etapas reales (0 ordenar, 1 resumen con IA, 2 armar archivos) */ onStage?: (i: number) => void } = {}): Promise<TailoredAts> {
  let res: Response
  try {
    res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "tailor", design: getDesign(), cv, offer, sourceText, extras: extras ?? undefined, adaptSummary: opts.adaptSummary, stream: opts.onStage ? true : undefined }), signal })
  } catch (e) {
    throw new Error(friendly((e as Error).message))
  }
  let j: Record<string, unknown>
  if (opts.onStage && (res.headers.get("content-type") ?? "").includes("ndjson")) {
    let result: Record<string, unknown> | null = null
    let failed = ""
    await readNdjson<Record<string, unknown>>(res, (e) => {
      if (e.t === "stage") opts.onStage?.(Number(e.i))
      else if (e.t === "error") failed = String(e.error ?? "")
      else if (e.t === "result") result = e
    })
    if (failed) throw new Error(failed)
    if (!result) throw new Error("La adaptación terminó sin resultado. Inténtalo de nuevo.")
    j = result
  } else {
    j = (await res.json().catch(() => ({}))) as Record<string, unknown>
    if (!res.ok) throw new Error(String(j.error ?? "No se pudo crear el CV para esta oferta."))
  }
  const file = (b64: unknown, name: unknown, type: string) => ({ blob: toBlob(String(b64), type), name: String(name), base64: String(b64) })
  return { cv: j.cv as CV, percent: j.percent as number, label: j.label as TailoredAts["label"], labelText: j.labelText as string, meets90: !!j.meets90, coverage: j.coverage as number, moved: j.moved as TailoredAts["moved"], summary: (j.summary as TailoredAts["summary"]) ?? { adapted: false, text: null, reason: null, hits: [] }, pages: Number(j.pages) || 1, layout: j.layout as TailoredAts["layout"], pdf: file(j.pdf, j.pdfName, PDF), docx: file(j.docx, j.docxName, DOCX) }
}

/** Vista previa del diseño: el PDF real con el diseño elegido (en Ajustes) y el CV de la persona, o uno de ejemplo si no hay. */
export type DesignPreview = { bytes: Uint8Array; pages: number; layout?: TailoredAts["layout"]; sample: boolean; pdf: { blob: Blob; name: string }; /** solo si se pidió con `files` */ docx?: { blob: Blob; name: string } }
export async function designPreviewClient(cv: CV | null, signal?: AbortSignal, files = false): Promise<DesignPreview> {
  const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "preview", cv: cv ?? undefined, design: getDesign(), files }), signal })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? "No se pudo preparar la vista previa.")
  const bin = atob(String(j.pdf))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return { bytes, pages: Number(j.pages) || 1, layout: j.layout as TailoredAts["layout"], sample: !!j.sample, pdf: { blob: toBlob(String(j.pdf), PDF), name: String(j.pdfName) }, docx: j.docx ? { blob: toBlob(String(j.docx), DOCX), name: String(j.docxName) } : undefined }
}

/** Lo que necesita la pantalla de resultado para dibujar el CV (optimizado u original) con el diseño ACTUAL. */
export type RenderDocInput = { cv: CV; sourceText?: string; extras?: AtsExtras | null; summary?: string | null; /** el CV tal cual venía, sin ningún ajuste */ plain?: boolean; /** ajustes que la persona rechazó */ skip?: string[]; /** viñetas reescritas que la persona aceptó */ rewrites?: { before: string; after: string }[] }
function previewFrom(j: Record<string, unknown>): DesignPreview {
  const bytes = Uint8Array.from(atob(String(j.pdf)), (c) => c.charCodeAt(0))
  return { bytes, pages: Number(j.pages) || 1, layout: j.layout as TailoredAts["layout"], sample: false, pdf: { blob: toBlob(String(j.pdf), PDF), name: String(j.pdfName) }, docx: j.docx ? { blob: toBlob(String(j.docx), DOCX), name: String(j.docxName) } : undefined }
}
export async function renderDocClient(input: RenderDocInput, signal?: AbortSignal, files = false): Promise<DesignPreview> {
  const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "render-doc", cv: input.cv, sourceText: input.sourceText, extras: input.extras ?? undefined, summary: input.summary ?? undefined, plain: input.plain === true, skip: input.skip, rewrites: input.rewrites, design: getDesign(), files }), signal })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? "No se pudo preparar la vista previa.")
  return previewFrom(j)
}
/** La versión ATS guardada en la cuenta, dibujada con el diseño actual (cuando la pantalla no tiene la generación a mano). */
export async function renderSavedPreviewClient(signal?: AbortSignal): Promise<DesignPreview> {
  const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "render-saved", design: getDesign() }), signal })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? "No se pudo preparar la vista previa.")
  return previewFrom(j)
}

/** Consejo corto de un tópico (IA local si responde; si no, el texto de las reglas). */
export async function explainTopicClient(label: string, issues: { title: string; detail: string; fix: string }[], signal?: AbortSignal): Promise<{ advice: string; source: "ia" | "reglas" }> {
  const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "explain-topic", label, issues }), signal })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? "No se pudo explicar.")
  return j
}

export type { AdjustmentView } from "@/lib/ats/adjustments"
/** Los ajustes que cambian algo en este CV (para aceptarlos o rechazarlos). */
export async function adjustmentsClient(input: { cv: CV; sourceText?: string; extras?: AtsExtras | null; summary?: string | null }, signal?: AbortSignal): Promise<import("@/lib/ats/adjustments").AdjustmentView[]> {
  const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "adjustments", cv: input.cv, sourceText: input.sourceText, extras: input.extras ?? undefined, summary: input.summary ?? undefined, design: getDesign() }), signal })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? "No se pudieron revisar los ajustes.")
  return j.adjustments ?? []
}

/** Viñetas con fórmulas débiles y su propuesta de la IA local (puede tardar unos segundos; sin Ollama vuelve vacío). */
export async function proposeRewritesClient(cv: CV, signal?: AbortSignal): Promise<{ before: string; after: string }[]> {
  const res = await fetch("/api/ats", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "propose-rewrites", cv }), signal })
  const j = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(j.error ?? "No se pudieron proponer mejoras de redacción.")
  return j.rewrites ?? []
}
