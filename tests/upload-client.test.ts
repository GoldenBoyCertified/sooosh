import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { uploadCvFile } from "@/lib/upload-client"

type Sent = { method: string; url: string; headers: Record<string, string>; body: unknown }
const sent: Sent[] = []
let script: { status: number; text?: string; network?: boolean }[] = []

class FakeXhr {
  upload: { onprogress: ((e: { lengthComputable: boolean; loaded: number; total: number }) => void) | null } = { onprogress: null }
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  onabort: (() => void) | null = null
  status = 0
  responseText = ""
  private m = ""
  private u = ""
  private h: Record<string, string> = {}
  open(m: string, u: string) {
    this.m = m
    this.u = u
  }
  setRequestHeader(k: string, v: string) {
    this.h[k] = v
  }
  abort() {
    this.onabort?.()
  }
  send(body: unknown) {
    sent.push({ method: this.m, url: this.u, headers: this.h, body })
    const next = script.shift() ?? { status: 200, text: "{}" }
    queueMicrotask(() => {
      this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 })
      if (next.network) return this.onerror?.()
      this.status = next.status
      this.responseText = next.text ?? ""
      this.onload?.()
    })
  }
}

const file = new File([new Uint8Array(1000)], "mi cv.pdf", { type: "application/pdf" })
const initOk = (body: unknown, status = 201) => vi.fn(async () => new Response(JSON.stringify(body), { status }))

describe("uploadCvFile · subida del CV desde el navegador", () => {
  beforeEach(() => {
    sent.length = 0
    script = []
    vi.stubGlobal("XMLHttpRequest", FakeXhr)
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("producción: el archivo va DIRECTO a la URL firmada, con sus cabeceras y como archivo (nunca por /api/upload)", async () => {
    const target = { method: "PUT", url: "https://x.supabase.co/sign/u/a.pdf?token=T", headers: { "content-type": "application/octet-stream", "x-upsert": "false" } }
    const f = initOk({ id: "a.pdf", name: "mi cv.pdf", size: 1000, type: "PDF", upload: target })
    vi.stubGlobal("fetch", f)
    const pcts: number[] = []
    const r = await uploadCvFile(file, { onProgress: (p) => pcts.push(p) })
    expect(r).toEqual({ id: "a.pdf", name: "mi cv.pdf", size: 1000, type: "PDF" })
    expect(f).toHaveBeenCalledTimes(1) // solo el «preparar» (JSON con nombre y peso), sin el archivo
    expect(JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body)).toEqual({ name: "mi cv.pdf", size: 1000 })
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatchObject({ method: "PUT", url: target.url, headers: target.headers })
    expect(sent[0].body).toBe(file) // el archivo tal cual, no un FormData
    expect(pcts).toContain(50)
  })
  it("tu Mac: sin URL firmada, el archivo viaja como multipart por /api/upload", async () => {
    vi.stubGlobal("fetch", initOk({ id: "x", name: "mi cv.pdf", size: 1000, type: "PDF", upload: null }))
    script = [{ status: 201, text: JSON.stringify({ id: "b.pdf", name: "mi cv.pdf", size: 1000, type: "PDF" }) }]
    const r = await uploadCvFile(file)
    expect(r.id).toBe("b.pdf")
    expect(sent[0]).toMatchObject({ method: "POST", url: "/api/upload" })
    expect(sent[0].body).toBeInstanceOf(FormData)
  })
  it("un corte de red se reintenta (hasta 2 veces) y termina bien", async () => {
    const target = { method: "PUT", url: "https://x/s?token=T", headers: {} }
    vi.stubGlobal("fetch", initOk({ id: "a.pdf", name: "mi cv.pdf", size: 1000, type: "PDF", upload: target }))
    script = [{ status: 0, network: true }, { status: 0, network: true }, { status: 200 }]
    const p = uploadCvFile(file)
    await vi.advanceTimersByTimeAsync(5000)
    expect((await p).id).toBe("a.pdf")
    expect(sent).toHaveLength(3)
  })
  it("tras 3 cortes seguidos falla con un mensaje claro", async () => {
    vi.stubGlobal("fetch", initOk({ id: "a.pdf", name: "n", size: 1, type: "PDF", upload: { method: "PUT", url: "https://x/s", headers: {} } }))
    script = [{ status: 0, network: true }, { status: 0, network: true }, { status: 0, network: true }]
    const p = uploadCvFile(file)
    const assertion = expect(p).rejects.toThrow(/Sin conexión/)
    await vi.advanceTimersByTimeAsync(5000)
    await assertion
    expect(sent).toHaveLength(3)
  })
  it("si Supabase rechaza la subida NO se reintenta (no tiene sentido repetir un rechazo)", async () => {
    vi.stubGlobal("fetch", initOk({ id: "a.pdf", name: "n", size: 1, type: "PDF", upload: { method: "PUT", url: "https://x/s", headers: {} } }))
    script = [{ status: 403, text: "{}" }]
    await expect(uploadCvFile(file)).rejects.toThrow(/No se pudo subir/)
    expect(sent).toHaveLength(1)
  })
  it("si el servidor rechaza el archivo al preparar (peso, formato), muestra SU mensaje y no sube nada", async () => {
    vi.stubGlobal("fetch", initOk({ error: "Pesa 12.0 MB y el máximo es 10.0 MB." }, 413))
    await expect(uploadCvFile(file)).rejects.toThrow("Pesa 12.0 MB y el máximo es 10.0 MB.")
    expect(sent).toHaveLength(0)
  })
})
