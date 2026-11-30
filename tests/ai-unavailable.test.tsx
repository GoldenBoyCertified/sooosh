import { readFileSync } from "node:fs"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"
import { AI_UNAVAILABLE, AiUnavailable } from "@/components/cv/ai-unavailable"
import { aiStatus, resetAiStatusCache } from "@/lib/ai/status"
import { policyFor } from "@/lib/auth/api-policy"

const read = (p: string) => readFileSync(p, "utf8")
const okFetch = (status = 200) => vi.fn(async () => new Response("{}", { status })) as unknown as typeof fetch

describe("aiStatus · ¿se puede leer un CV ahora?", () => {
  afterEach(() => {
    resetAiStatusCache()
    vi.unstubAllEnvs()
  })
  it("sin OLLAMA_URL u OLLAMA_MODEL (Vercel) no está disponible y ni siquiera pregunta a nadie", async () => {
    const f = okFetch()
    expect(await aiStatus({ env: {}, fetchImpl: f })).toEqual({ available: false, reason: "no-configurada" })
    expect(await aiStatus({ env: { OLLAMA_URL: "http://x" }, fetchImpl: f })).toEqual({ available: false, reason: "no-configurada" })
    expect(f).not.toHaveBeenCalled()
  })
  it("configurado y Ollama responde → disponible (pregunta por /api/tags, con tope de tiempo)", async () => {
    const f = okFetch()
    expect(await aiStatus({ env: { OLLAMA_URL: "http://localhost:11434/", OLLAMA_MODEL: "m" }, fetchImpl: f })).toEqual({ available: true })
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, { signal: AbortSignal }]
    expect(url).toBe("http://localhost:11434/api/tags")
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })
  it("configurado pero apagado, caído o con error → no disponible (no lanza)", async () => {
    const env = { OLLAMA_URL: "http://x", OLLAMA_MODEL: "m" }
    const down = vi.fn(async () => {
      throw new Error("ECONNREFUSED")
    }) as unknown as typeof fetch
    expect(await aiStatus({ env, fetchImpl: down })).toEqual({ available: false, reason: "no-responde" })
    expect(await aiStatus({ env, fetchImpl: okFetch(500) })).toEqual({ available: false, reason: "no-responde" })
  })
  it("recuerda la respuesta 20 s (no le pregunta a Ollama en cada carga de página)", async () => {
    vi.stubEnv("OLLAMA_URL", "http://x")
    vi.stubEnv("OLLAMA_MODEL", "m")
    const f = okFetch()
    vi.stubGlobal("fetch", f)
    await aiStatus({ now: 1000 })
    await aiStatus({ now: 1000 + 19_000 })
    expect(f).toHaveBeenCalledTimes(1)
    await aiStatus({ now: 1000 + 21_000 })
    expect(f).toHaveBeenCalledTimes(2)
    vi.unstubAllGlobals()
  })
  it("la ruta exige sesión y solo devuelve sí/no y la razón (nunca la dirección ni el modelo)", async () => {
    expect(policyFor("/api/ai/status")).toMatchObject({ access: "sesion" })
    vi.stubEnv("OLLAMA_URL", "")
    vi.stubEnv("OLLAMA_MODEL", "")
    const { GET } = await import("@/app/api/ai/status/route")
    const body = await (await GET()).json()
    expect(body).toEqual({ available: false, reason: "no-configurada" })
  })
})

describe("el aviso previo", () => {
  it("dice con claridad que la lectura no está disponible y qué sí se puede hacer, con el componente Alert de shadcn", () => {
    const html = renderToStaticMarkup(<AiUnavailable />)
    expect(html).toContain('data-slot="alert"')
    expect(html).toContain(AI_UNAVAILABLE.title)
    expect(AI_UNAVAILABLE.title).toBe("La lectura de CV no está disponible por ahora")
    expect(AI_UNAVAILABLE.description).toMatch(/buscador de ofertas/)
    expect(html).not.toMatch(/ollama|env\.local|OLLAMA/i) // nada de texto de desarrollo
  })
  it("las tres puertas de subida lo usan y NO piden el archivo cuando la IA no está disponible", () => {
    const entry = read("components/wizard/entry-screen.tsx")
    expect(entry).toContain("useAiAvailable() === false")
    expect(entry).toContain('disabled: phase === "parsing" || aiDown') // la zona de soltar queda inactiva
    expect(entry).toContain("<AiUnavailable />")
    const panel = read("components/jobs/search-profile-panel.tsx")
    expect(panel).toContain("aiDown ? (")
    expect(panel).toContain("<AiUnavailable />")
    const resume = read("components/cv/your-resume.tsx")
    expect(resume).toContain("{aiDown && <AiUnavailable")
    expect(resume).toContain("if (!aiDown && stored?.fileId") // no intenta releer con IA
    expect(resume).toContain("if (aiDown) return void toast.info(AI_UNAVAILABLE.title)") // y no abre el selector de archivos
  })
  it("mientras se comprueba (o si la comprobación falla) NO se bloquea a nadie: solo `false` bloquea", () => {
    const hook = read("lib/ai/use-ai-available.ts")
    expect(hook).toContain("useState<boolean | null>(null)")
    expect(hook).toContain('typeof s?.available === "boolean" ? s.available : null')
  })
})
