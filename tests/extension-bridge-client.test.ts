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
