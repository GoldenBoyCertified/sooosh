/**
 * Piloto del motor OCRia-nano-1 (LlamaIndex, vía LiteParse) para leer las franjas de un CV escaneado.
 * Medición y límites: docs/INVESTIGACION-OCR.md. **Apagado por defecto**: solo se enciende con `OCR_ENGINE=ocria`, y solo debe encenderse
 * cuando la licencia de los modelos esté resuelta (prohíbe usarlos dentro de un «servicio competidor»; ver §Licencia del documento).
 * Si algo falla (paquete o modelos ausentes, error de lectura, texto pobre) quien llama vuelve a Tesseract: este módulo nunca es el único camino.
 */

type LiteParseLike = { parse(input: Buffer | Uint8Array): Promise<{ text?: string }> }
export type OcriaLoader = () => Promise<LiteParseLike>

export type OcrEngineName = "tesseract" | "ocria"

/** Motor elegido por la variable de entorno; cualquier otro valor deja Tesseract. */
export function chosenEngine(env: Record<string, string | undefined> = process.env): OcrEngineName {
  return env.OCR_ENGINE?.trim().toLowerCase() === "ocria" ? "ocria" : "tesseract"
}

/** Carga perezosa: el paquete NO es dependencia del proyecto (se instala solo donde se prueba el piloto). El nombre va en una variable para que el empaquetador no lo busque. */
export const loadLiteParse: OcriaLoader = async () => {
  const name = "@llamaindex/liteparse"
  const mod = (await import(/* webpackIgnore: true */ name)) as { LiteParse: new (cfg: Record<string, unknown>) => LiteParseLike }
  return new mod.LiteParse({ ocrBackend: "ocria-nano", outputFormat: "text", ocrLanguage: "spa" })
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
