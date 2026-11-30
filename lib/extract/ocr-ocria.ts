/**
 * Piloto del motor OCRia-nano-1 (LlamaIndex, vía LiteParse) para leer las franjas de un CV escaneado.
 * Medición y límites: docs/INVESTIGACION-OCR.md. Activo en producción (Vercel); en local solo con `OCR_ENGINE=ocria`. Licencia: decisión de Juan del 29-nov-2026 en el documento (reabrir antes de hacer Sooosh público).
 * Si algo falla (paquete o modelos ausentes, error de lectura, texto pobre) quien llama vuelve a Tesseract: este módulo nunca es el único camino.
 */

type LiteParseLike = { parse(input: Buffer | Uint8Array): Promise<{ text?: string }> }
export type OcriaLoader = () => Promise<LiteParseLike>

export type OcrEngineName = "tesseract" | "ocria"

/**
 * Motor elegido. `OCR_ENGINE=ocria|tesseract` manda siempre; sin ella, OCRia en producción (Vercel) y Tesseract en local y en las pruebas
 * (así `pnpm dev` y `pnpm test` no bajan modelos de la red).
 */
export function chosenEngine(env: Record<string, string | undefined> = process.env): OcrEngineName {
  const v = env.OCR_ENGINE?.trim().toLowerCase()
  if (v === "ocria" || v === "tesseract") return v
  return env.VERCEL ? "ocria" : "tesseract"
}

/** Carpeta de usuario con permiso de escritura: en Vercel el disco es de solo lectura salvo /tmp, y el paquete guarda los modelos en `$HOME/.cache/liteparse/models`. */
export const OCRIA_HOME = "/tmp/sooosh-ocria-home"
/** Tiempo máximo para preparar el motor (bajar ~58 MB la primera vez en frío); si se pasa, esa lectura usa Tesseract y los modelos siguen bajando. */
export const OCRIA_LOAD_MS = 25_000

type LiteParseModule = { LiteParse: new (cfg: Record<string, unknown>) => LiteParseLike; models: { list(): { name: string; complete: boolean }[]; pull(spec?: string, o?: { quiet?: boolean }): Promise<string> } }

let shared: Promise<LiteParseLike> | null = null

/** Carga perezosa del paquete (el nombre va en una variable para que el empaquetador no lo resuelva) y descarga de modelos si faltan. Una sola vez por instancia de la función. */
export const loadLiteParse: OcriaLoader = () => {
  shared ??= (async () => {
    if (process.env.VERCEL) process.env.HOME = OCRIA_HOME
    const name = "@llamaindex/liteparse"
    const mod = (await import(/* webpackIgnore: true */ name)) as LiteParseModule
    if (!mod.models.list().some((m) => m.name.startsWith("ocria-nano") && m.complete)) await mod.models.pull("ocria-nano", { quiet: true })
    return new mod.LiteParse({ ocrBackend: "ocria-nano", outputFormat: "text", ocrLanguage: "spa" })
  })().catch((e) => {
    shared = null // que el próximo CV reintente en vez de quedar roto hasta el reinicio
    throw e
  })
  return Promise.race([shared, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("OCRia tardó en prepararse")), OCRIA_LOAD_MS))])
}

/** Texto mínimo por imagen para fiarse del resultado; por debajo se considera lectura fallida y se usa Tesseract. */
export const MIN_CHARS_PER_IMAGE = 20

export type OcriaResult = { text: string; ms: number; pages: number } | null

/** Lee cada imagen con OCRia-nano-1, en serie (usa varios hilos por dentro). Devuelve null si no se puede o si el texto es pobre. */
export async function ocrWithOcria(images: Uint8Array[], separator = "\n\n", load: OcriaLoader = loadLiteParse): Promise<OcriaResult> {
  if (images.length === 0) return null
  const t0 = Date.now()
  try {
    const lp = await load()
    const parts: string[] = []
    for (const img of images) parts.push(((await lp.parse(Buffer.from(img))).text ?? "").trim())
    const text = parts.join(separator)
    if (text.replace(/\s/g, "").length < MIN_CHARS_PER_IMAGE * images.length) return null
    return { text, ms: Date.now() - t0, pages: images.length }
  } catch {
    return null
  }
}
