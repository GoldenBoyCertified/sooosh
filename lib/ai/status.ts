/**
 * ¿Está disponible la IA de lectura de CV? (30-nov-2026). La IA es Ollama local: en Vercel no hay `OLLAMA_URL`, y en tu Mac puede estar apagado.
 * Se comprueba ANTES de pedir el archivo para avisar con claridad y no hacer subir un CV que no se va a poder leer. Rápido (tope de 1,5 s) y con
 * memoria de 20 s por instancia, para no preguntarle a Ollama en cada carga de página.
 */
export type AiStatus = { available: boolean; reason?: "no-configurada" | "no-responde" }

const TIMEOUT_MS = 1500
const CACHE_MS = 20_000
let cache: { at: number; status: AiStatus } | null = null

export async function aiStatus(opts: { env?: Record<string, string | undefined>; fetchImpl?: typeof fetch; now?: number } = {}): Promise<AiStatus> {
  const env = opts.env ?? process.env
  const now = opts.now ?? Date.now()
  const url = (env.OLLAMA_URL ?? "").replace(/\/$/, "")
  if (!url || !env.OLLAMA_MODEL) return { available: false, reason: "no-configurada" }
  if (!opts.env && cache && now - cache.at < CACHE_MS) return cache.status
  let status: AiStatus
  try {
    const res = await (opts.fetchImpl ?? fetch)(`${url}/api/tags`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" })
    status = res.ok ? { available: true } : { available: false, reason: "no-responde" }
  } catch {
    status = { available: false, reason: "no-responde" }
  }
  if (!opts.env) cache = { at: now, status }
  return status
}

/** Solo pruebas. */
export const resetAiStatusCache = () => void (cache = null)
