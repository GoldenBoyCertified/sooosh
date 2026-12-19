import { NextResponse } from "next/server"
import { AIError } from "@/lib/ai"
import { parseOfferText } from "@/lib/ai/parse-offer"
import { cacheEnabled, getCached, putCached, sha256, versionFor } from "@/lib/cache/results"
import { getCacheDb } from "@/lib/db/cache"
import { cleanOfferText } from "@/lib/offer/clean"
import { fetchOffer, OfferError } from "@/lib/offer/fetch-url"
import { offerCardFor } from "@/lib/jobs/offer-card"
import { getDb } from "@/lib/db"
import { learnFromLinks } from "@/lib/sources/learn"
import { OFFER_MAX_CHARS, OFFER_MIN_CHARS, type Offer } from "@/lib/schemas/offer"

/** Tiempo máximo de la función en Vercel (s): la IA local tarda minutos en leer un CV; con el tope por defecto se cortaría a mitad. */
export const maxDuration = 300

const AI_STATUS = { not_configured: 500, unreachable: 503, model_missing: 503, timeout: 504, invalid_output: 502 } as const
const OFFER_STATUS = { invalid_url: 400, blocked_host: 400, login_required: 422, unreachable: 502, not_html: 422, empty: 422, too_large: 413 } as const

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms)
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    )
  })
}

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

/** El análisis de un texto (capas 2 y 3 + la tarjeta de reglas). `onStage` informa el paso real en que va. */
async function analyzeText(rawInput: string, alreadyCleaned: boolean, signal: AbortSignal, onStage?: (i: 0 | 1 | 2) => void, link?: string, isolated = false) {
  const raw = rawInput.trim()
  if (raw.length < OFFER_MIN_CHARS) throw new HttpError(`La oferta es muy corta (${raw.length} de ${OFFER_MIN_CHARS} caracteres como mínimo). Pega el texto completo.`, 400)
  if (raw.length > OFFER_MAX_CHARS * 2) throw new HttpError(`La oferta es demasiado larga (máximo ${OFFER_MAX_CHARS} caracteres).`, 413)
  onStage?.(0)
  // ¿Ya se analizó exactamente este texto? Se reutiliza (huella = hash del texto + si ya venía limpio).
  const key = `offer:${sha256(raw + (alreadyCleaned ? "|limpio" : isolated ? "|aislado" : ""))}`
  const version = versionFor("offer")
  // La memoria de resultados es solo un atajo: si tarda más de 1,5 s (conexión ocupada) se sigue sin ella en vez de dejar a la persona esperando.
  const cached = cacheEnabled()
    ? await withTimeout(
        (async () => {
          const d = await getCacheDb()
          return { d, hit: await getCached<Record<string, unknown>>(d, key, "offer", version) }
        })(),
        1500,
      ).catch(() => null)
    : null
  const db = cached?.d ?? null
  const hit = cached?.hit ?? null
  // La tarjeta (ubicación, modalidad, contrato, sueldo, habilidades) se calcula SIEMPRE al responder (reglas, sin IA): así también la tienen las respuestas guardadas antes de que existiera.
  if (hit) {
    onStage?.(2)
    return { ...hit, cache: true, card: offerCardFor(hit.offer as Offer, String(hit.text ?? raw), link) }
  }
  const cleaning = alreadyCleaned ? { text: raw, removed: 0, llm: false, warning: undefined } : await cleanOfferText(raw, { signal, useLlm: !isolated })
  const text = cleaning.text.slice(0, OFFER_MAX_CHARS)
  if (text.length < OFFER_MIN_CHARS) throw new HttpError("Tras quitar comentarios y ruido quedó muy poco texto. Revisa que hayas pegado la oferta completa.", 400)
  onStage?.(1)
  const { data, meta, dropped } = await parseOfferText(text, signal, { rules: isolated })
  const payload = { offer: data, text, dropped, meta, cleaning: { removed: cleaning.removed, llm: cleaning.llm, warning: cleaning.warning } }
  if (db) void putCached(db, key, "offer", version, payload).catch(() => {})
  onStage?.(2)
  return { ...payload, card: offerCardFor(data, text, link) }
}

function streamAnalysis(text: string, alreadyCleaned: boolean, signal: AbortSignal, link?: string, isolated = false) {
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
        send({ t: "result", ...(await analyzeText(text, alreadyCleaned, signal, (i) => send({ t: "stage", i }), link, isolated)) })
      } catch (e) {
        if (e instanceof HttpError) send({ t: "error", error: e.message, code: "invalid" })
        else if (e instanceof AIError) send({ t: "error", error: e.message, code: e.code })
        else if ((e as Error).name === "AbortError") send({ t: "error", error: "Lectura cancelada.", code: "aborted" })
        else {
          console.error("[offer/stream]", e)
          send({ t: "error", error: "Error inesperado al leer la oferta." })
        }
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

/**
 * Pipeline de ofertas en capas:
 *  1. extracción determinista (JSON-LD, selectores por sitio, Readability);
 *  2. limpieza con el modelo local (solo deja contenido propio de la oferta);
 *  3. estructuración con el modelo local + guardia anti-invención (toda frase debe existir en el texto fuente).
 *
 * `{ url }`  → capas 1 y 2: devuelve `{ text, method, site?, removed, llm, warning? }` para que el usuario lo revise.
 * `{ text, cleaned? }` → (capa 2 si no viene ya limpio) y capa 3: devuelve `{ offer, text, dropped, cleaning }`.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { text?: unknown; url?: unknown; cleaned?: unknown; stream?: unknown; link?: unknown; isolated?: unknown } | null
  try {
    if (typeof body?.url === "string") {
      const page = await fetchOffer(body.url, { signal: request.signal })
      const c = await cleanOfferText(page.text, { signal: request.signal })
      if (c.text.length < 60) {
        throw new OfferError("empty", "No encontramos el contenido de la oferta en esa página. Copia el texto de la oferta y pégalo en la pestaña «Pegar texto».")
      }
      // Si el enlace es de una empresa con tablero público, sus demás vacantes entran a las próximas lecturas. Nunca frena la respuesta si la base falla.
      try {
        await withTimeout(learnFromLinks(getDb(), [body.url]), 1500)
      } catch {
        /* sin base de datos o lenta: no importa */
      }
      return NextResponse.json({ text: c.text, method: page.method, site: page.site, removed: c.removed, llm: c.llm, warning: c.warning, postedAt: page.ld?.datePosted, validThrough: page.ld?.validThrough })
    }
    if (typeof body?.text === "string") {
      const text = body.text
      const cleaned = body.cleaned === true
      // Con `stream: true` la respuesta sale por etapas REALES (NDJSON, como `/api/ats`): 0 leer y limpiar, 1 separar requisitos y funciones con el modelo, 2 armar el resumen.
      // `link`: el enlace de la oferta (si lo hay): de él sale «Se aplica en Indeed».
      const link = typeof body.link === "string" && /^https?:\/\//i.test(body.link) ? body.link.slice(0, 500) : undefined
      // `isolated`: el favorito ya aisló el bloque de la oferta; se sigue quitando el ruido evidente y las órdenes a una IA, pero sin gastar el modelo en limpiar (medido: quitaba 0 líneas en ~8,5 s).
      const isolated = body.isolated === true
      if (body.stream === true) return streamAnalysis(text, cleaned, request.signal, link, isolated)
      return NextResponse.json(await analyzeText(text, cleaned, request.signal, undefined, link, isolated))
    }
    return NextResponse.json({ error: "Envía el texto o el enlace de la oferta." }, { status: 400 })
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status })
    if (e instanceof OfferError) return NextResponse.json({ error: e.message, code: e.code }, { status: OFFER_STATUS[e.code] })
    if (e instanceof AIError) return NextResponse.json({ error: e.message, code: e.code }, { status: AI_STATUS[e.code] })
    console.error("[offer]", e)
    return NextResponse.json({ error: "Error inesperado al leer la oferta." }, { status: 500 })
  }
}
