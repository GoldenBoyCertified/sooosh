import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { expect, it, vi } from "vitest"

vi.hoisted(() => void (process.env.UPLOAD_STORE = "supabase"))
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => ({ id: "bench-e2e" }) }))

import { POST as ats } from "@/app/api/ats/route"
import { POST as parse } from "@/app/api/cv/parse/route"
import { DELETE, POST as upload } from "@/app/api/upload/route"

/**
 * Cadena COMPLETA con el almacén real de Supabase y el Ollama real, con las MISMAS rutas de la app (sin red HTTP de Vercel):
 * preparar → subir directo con la URL firmada (el CV real de 8,7 MB) → leer (extracción + IA local) → revisar el archivo ORIGINAL (`ats original`) → borrar → ya no se puede leer.
 */
const FILE = process.env.BENCH_BIG_FILE ?? path.join("Pruebas VC", "juan-buitrago-cv.pdf")

it("subir → leer → revisar el original → borrar, con el almacén real", async () => {
  const bytes = readFileSync(FILE)
  const t: Record<string, number> = {}
  const lap = async <T>(k: string, f: () => Promise<T>) => {
    const t0 = Date.now()
    try {
      return await f()
    } finally {
      t[k] = Date.now() - t0
    }
  }

  const init = await lap("preparar", () => upload(new Request("http://x/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: path.basename(FILE), size: bytes.length }) })))
  expect(init.status).toBe(201)
  const meta = (await init.json()) as { id: string; upload: { method: string; url: string; headers: Record<string, string> } }
  expect(meta.upload).toBeTruthy()

  const put = await lap("subir", () => fetch(meta.upload.url, { method: meta.upload.method, headers: meta.upload.headers, body: new Uint8Array(bytes) }))
  expect(put.status, await put.clone().text()).toBeLessThan(300)

  const parsed = await lap("leer", async () => {
    const r = await parse(new Request("http://x/api/cv/parse", { method: "POST", body: JSON.stringify({ id: meta.id }) }))
    const ev = (await r.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l) as { t: string; error?: string; cv?: { header: { fullName: string }; experience: unknown[] }; sourceText?: string })
    return ev
  })
  const last = parsed.at(-1)!
  expect(last.error ?? "").toBe("")
  expect(last.t).toBe("result")
  expect(last.cv!.header.fullName.length).toBeGreaterThan(3)
  expect(last.cv!.experience.length).toBeGreaterThan(0)

  const orig = await lap("original", async () => {
    const r = await ats(new Request("http://x/api/ats", { method: "POST", body: JSON.stringify({ action: "original", cv: last.cv, fileId: meta.id, fileName: path.basename(FILE), sourceText: last.sourceText }) }))
    return { status: r.status, body: (await r.json()) as { percent?: number | null; error?: string } }
  })
  expect(orig.status, JSON.stringify(orig.body)).toBe(200)
  expect(typeof orig.body.percent).toBe("number")

  expect((await DELETE(new Request(`http://x/api/upload?id=${meta.id}`, { method: "DELETE" }))).status).toBe(204)
  const after = await parse(new Request("http://x/api/cv/parse", { method: "POST", body: JSON.stringify({ id: meta.id }) }))
  expect(after.status).toBe(404)

  writeFileSync(process.env.BENCH_E2E_OUT ?? "/tmp/upload-e2e.json", JSON.stringify({ bytes: bytes.length, ms: t, name: last.cv!.header.fullName.slice(0, 1) + "…", jobs: last.cv!.experience.length, atsOriginal: orig.body.percent }, null, 2))
}, 600_000)
