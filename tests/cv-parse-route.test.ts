import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const user = vi.hoisted(() => ({ id: "user-ana" as string | null }))
const fs = vi.hoisted(() => ({ mkdir: vi.fn(), appendFile: vi.fn(), writeFile: vi.fn() }))
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => (user.id ? { id: user.id } : null) }))
// El disco de Vercel es de solo lectura: cualquier intento de escribir falla con EROFS.
vi.mock("node:fs/promises", async (orig) => {
  const real = await orig<typeof import("node:fs/promises")>()
  const erofs = () => Promise.reject(Object.assign(new Error("EROFS: read-only file system"), { code: "EROFS" }))
  fs.mkdir.mockImplementation(erofs)
  fs.appendFile.mockImplementation(erofs)
  fs.writeFile.mockImplementation(erofs)
  return { ...real, default: real, mkdir: fs.mkdir, appendFile: fs.appendFile, writeFile: fs.writeFile }
})
// La caché local lanza EN SECO al crear su carpeta (como en Vercel antes del arreglo).
vi.mock("@/lib/db/cache", () => ({
  getCacheDb: () => {
    throw new Error("EROFS: no se puede crear data/")
  },
}))
vi.mock("@/lib/cv/pipeline", () => ({
  runCvPipeline: async (text: string) => ({
    cv: { header: { fullName: "Ana Pérez", links: [] }, experience: [], education: [], skills: [], languages: [], projects: [], certifications: [] },
    diagnosis: { strengths: [] },
    method: "reglas",
    timings: {},
    llmCalls: 0,
    truncated: false,
    textLen: text.length,
  }),
  PROMPTS: {},
  STAGES: [],
}))

import { POST } from "@/app/api/cv/parse/route"
import { setUploadStoreForTests, type UploadStore } from "@/lib/upload-store"

function store(kind: "disk" | "supabase", files: Map<string, Buffer>): UploadStore {
  return { kind, prepare: async () => null, put: async () => {}, get: async (o, id) => files.get(`${o}/${id}`) ?? null, remove: async () => {}, sweep: async () => 0 }
}
const ID = "11111111-2222-3333-4444-555555555555.txt"
const CV_TEXT = "Ana Pérez\nProduct Designer\nExperiencia: diseñé la app de pagos de una fintech durante tres años."
const call = (id = ID) => POST(new Request("http://x/api/cv/parse", { method: "POST", body: JSON.stringify({ id }) }))
async function events(r: Response) {
  return (await r.text()).split("\n").filter(Boolean).map((l) => JSON.parse(l) as { t: string; error?: string })
}

describe("POST /api/cv/parse · producción (disco de solo lectura)", () => {
  beforeEach(() => {
    user.id = "user-ana"
    fs.mkdir.mockClear()
    fs.appendFile.mockClear()
    fs.writeFile.mockClear()
  })
  afterEach(() => setUploadStoreForTests(null))

  it("lee el CV desde el almacén y termina bien SIN escribir nada en disco (antes, el mkdir final tiraba toda la lectura)", async () => {
    setUploadStoreForTests(store("supabase", new Map([[`user-ana/${ID}`, Buffer.from(CV_TEXT)]])))
    const ev = await events(await call())
    expect(ev.at(-1)?.t).toBe("result")
    expect(ev.some((e) => e.t === "error")).toBe(false)
    expect(fs.mkdir).not.toHaveBeenCalled()
    expect(fs.appendFile).not.toHaveBeenCalled()
    expect(fs.writeFile).not.toHaveBeenCalled()
  })
  it("aunque la caché local lance en seco al abrirse (con la caché activa), la lectura sigue y termina", async () => {
    vi.stubEnv("RESULT_CACHE", "on")
    vi.stubEnv("VERCEL", "")
    setUploadStoreForTests(store("supabase", new Map([[`user-ana/${ID}`, Buffer.from(CV_TEXT)]])))
    expect((await events(await call())).at(-1)?.t).toBe("result")
    vi.unstubAllEnvs()
  })
  it("un archivo que no está en el almacén da 404 claro", async () => {
    setUploadStoreForTests(store("supabase", new Map()))
    const r = await call()
    expect(r.status).toBe(404)
    expect((await r.json()).error).toMatch(/Vuelve a subirlo/)
  })
  it("una persona no puede leer el archivo de otra aunque conozca el id", async () => {
    setUploadStoreForTests(store("supabase", new Map([[`user-ana/${ID}`, Buffer.from(CV_TEXT)]])))
    user.id = "user-beto"
    expect((await call()).status).toBe(404)
  })
  it("un archivo de más de 10 MB (subido directo, saltándose el tope del formulario) se rechaza antes de usar la IA", async () => {
    setUploadStoreForTests(store("supabase", new Map([[`user-ana/${ID}`, Buffer.alloc(10 * 1024 * 1024 + 1)]])))
    const r = await call()
    expect(r.status).toBe(413)
    expect((await r.json()).error).toMatch(/máximo/)
  })
  it("un id inválido (../) se rechaza", async () => {
    setUploadStoreForTests(store("supabase", new Map()))
    expect((await call("../../etc/passwd")).status).toBe(400)
  })
  it("en tu Mac (disco) sí intenta guardar el registro local, y si no puede, tampoco rompe la lectura", async () => {
    setUploadStoreForTests(store("disk", new Map([[`user-ana/${ID}`, Buffer.from(CV_TEXT)]])))
    const ev = await events(await call())
    expect(ev.at(-1)?.t).toBe("result")
    expect(fs.mkdir).toHaveBeenCalled()
  })
})
