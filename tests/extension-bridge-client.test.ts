import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { askExtension } from "@/lib/extension/bridge-client"

/** Una ventana mínima: `postMessage` entrega el mensaje a los oyentes con el origen de la propia página, como el navegador. */
function fakeWindow(onApp?: (m: { type: string }, reply: (r: object) => void) => void) {
  const listeners = new Set<(e: MessageEvent) => void>()
  const win: Record<string, unknown> = {
    location: { origin: "http://localhost:3000" },
    addEventListener: (_: string, fn: (e: MessageEvent) => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: (e: MessageEvent) => void) => listeners.delete(fn),
    postMessage: (data: { source?: string; type: string }, origin: string) => {
      const emit = (d: object, o = origin) => queueMicrotask(() => listeners.forEach((l) => l({ source: win, origin: o, data: d } as unknown as MessageEvent)))
      if (data.source === "sooosh-app") onApp?.(data, (r) => emit({ source: "sooosh-ext", ...r }))
    },
  }
  vi.stubGlobal("window", win)
  return win
}

describe("el puente de la app con la extensión", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("sin extensión instalada nadie contesta y devuelve null al vencer el tiempo", async () => {
    fakeWindow()
    const p = askExtension({ type: "status" }, 500)
    await vi.advanceTimersByTimeAsync(600)
    expect(await p).toBeNull()
  })

  it("«status» recibe la respuesta de la extensión", async () => {
    fakeWindow((m, reply) => m.type === "status" && reply({ type: "status", ok: true, connected: true, campos: 7 }))
    const r = await askExtension({ type: "status" })
    expect(r).toMatchObject({ connected: true, campos: 7 })
  })

  it("«disconnect» espera «disconnected» y «connect» espera «connected»", async () => {
    fakeWindow((m, reply) => reply({ type: m.type === "connect" ? "connected" : "disconnected", ok: true }))
    expect(await askExtension({ type: "disconnect" })).toMatchObject({ ok: true })
    expect(await askExtension({ type: "connect", values: {}, prefs: { showSend: false, autoAccept: false } })).toMatchObject({ ok: true })
  })

  it("ignora respuestas de otro origen", async () => {
    const win = fakeWindow()
    const p = askExtension({ type: "status" }, 500)
    ;(win.postMessage as (d: object, o: string) => void)({ source: "otro", type: "status" }, "https://evil.test")
    await vi.advanceTimersByTimeAsync(600)
    expect(await p).toBeNull()
  })
})

describe("el CV en PDF que viaja a la extensión", () => {
  const cv = { header: { fullName: "Ana Cruz" } } as never
  afterEach(() => vi.unstubAllGlobals())

  it("pide el PDF a /api/export y lo entrega en base64 con el nombre del archivo", async () => {
    const calls: unknown[] = []
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
      calls.push([url, JSON.parse(init.body).format])
      return new Response(new Uint8Array([37, 80, 68, 70]))
    })
    const { cvFileForExtension } = await import("@/lib/extension/bridge-client")
    expect(await cvFileForExtension(cv)).toEqual({ name: "CV-Ana-Cruz.pdf", mime: "application/pdf", base64: "JVBERg==" })
    expect(calls).toEqual([["/api/export", "pdf"]])
  })
  it("si no se pudo crear o pesa más del tope, no viaja (la persona lo adjunta a mano)", async () => {
    const { cvFileForExtension, MAX_CV_BYTES } = await import("@/lib/extension/bridge-client")
    vi.stubGlobal("fetch", async () => new Response("error", { status: 500 }))
    expect(await cvFileForExtension(cv)).toBeUndefined()
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(MAX_CV_BYTES + 1)))
    expect(await cvFileForExtension(cv)).toBeUndefined()
    vi.stubGlobal("fetch", async () => {
      throw new Error("sin red")
    })
    expect(await cvFileForExtension(cv)).toBeUndefined()
  })
})

describe("reenvío automático del perfil al guardar «Your resume»", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.resetModules()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })
  const cv = { header: { fullName: "Juan Buitrago", email: "juan@example.com", phone: "+57 319 220 0959", links: [] }, experience: [], education: [], skills: [] } as never

  it("con la extensión conectada le reenvía solo los valores llenables, y no repite si no cambió nada", async () => {
    const seen: { type: string; values?: Record<string, { value: string }> }[] = []
    fakeWindow((m, reply) => {
      seen.push(m as never)
      if (m.type === "status") reply({ type: "status", ok: true, connected: true })
      if (m.type === "profile") reply({ type: "profile", ok: true, campos: 3 })
    })
    const { syncExtensionProfile } = await import("@/lib/extension/bridge-client")
    const p = syncExtensionProfile(cv)
    await vi.advanceTimersByTimeAsync(10)
    await p
    const sent = seen.find((m) => m.type === "profile")
    expect(sent?.values?.email?.value).toBe("juan@example.com")
    expect(Object.keys(sent ?? {})).not.toContain("cv") // el CV en PDF no se reenvía
    seen.length = 0
    const again = syncExtensionProfile(cv)
    await vi.advanceTimersByTimeAsync(10)
    await again
    expect(seen.map((m) => m.type)).toEqual(["status"]) // mismo perfil: solo pregunta, no vuelve a enviar
  })

  it("sin conexión no envía nada", async () => {
    const seen: string[] = []
    fakeWindow((m, reply) => {
      seen.push(m.type)
      if (m.type === "status") reply({ type: "status", ok: true, connected: false })
    })
    const { syncExtensionProfile } = await import("@/lib/extension/bridge-client")
    const p = syncExtensionProfile(cv)
    await vi.advanceTimersByTimeAsync(10)
    await p
    expect(seen).toEqual(["status"])
  })

  it("sin extensión instalada no estorba y no vuelve a preguntar durante un minuto", async () => {
    const seen: string[] = []
    fakeWindow((m) => void seen.push(m.type)) // nadie contesta
    const { syncExtensionProfile } = await import("@/lib/extension/bridge-client")
    const p = syncExtensionProfile(cv)
    await vi.advanceTimersByTimeAsync(1000)
    await p
    const q = syncExtensionProfile(cv)
    await vi.advanceTimersByTimeAsync(1000)
    await q
    expect(seen).toEqual(["status"])
  })
})

describe("el CV ORIGINAL que viaja a la extensión", () => {
  afterEach(() => vi.unstubAllGlobals())
  const withProfile = (p: unknown) => vi.stubGlobal("localStorage", { getItem: () => (p ? JSON.stringify(p) : null), setItem() {}, removeItem() {} })
  const profile = { cv: { header: { fullName: "Ana" } }, label: "Ana", fileId: "22222222-2222-4222-8222-222222222222.pdf", file: { name: "Mi-CV-Ana.pdf", type: "PDF", size: 8 }, updatedAt: "2026-12-10T00:00:00.000Z" }

  it("lo pide al almacén por su id y lo entrega con su nombre original", async () => {
    vi.resetModules()
    withProfile(profile)
    const urls: string[] = []
    vi.stubGlobal("fetch", async (u: string) => (urls.push(u), new Response(new Uint8Array([37, 80, 68, 70]))))
    const { originalCvForExtension } = await import("@/lib/extension/bridge-client")
    expect(await originalCvForExtension()).toEqual({ name: "Mi-CV-Ana.pdf", mime: "application/pdf", base64: "JVBERg==" })
    expect(urls[0]).toContain("/api/upload?id=22222222-2222-4222-8222-222222222222.pdf")
  })
  it("sin CV subido, vencido (404) o de un tipo que no se adjunta, no hay original", async () => {
    vi.resetModules()
    const { originalCvForExtension } = await import("@/lib/extension/bridge-client")
    withProfile(null)
    expect(await originalCvForExtension()).toBeUndefined()
    withProfile(profile)
    vi.stubGlobal("fetch", async () => new Response("no", { status: 404 }))
    expect(await originalCvForExtension()).toBeUndefined()
    withProfile({ ...profile, fileId: "22222222-2222-4222-8222-222222222222.txt" })
    expect(await originalCvForExtension()).toBeUndefined()
  })
})
