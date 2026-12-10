import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const user = vi.hoisted(() => ({ id: "user-ana" as string | null }))
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => (user.id ? { id: user.id } : null) }))

import { DELETE, GET, POST } from "@/app/api/upload/route"
import { setUploadStoreForTests, type UploadStore } from "@/lib/upload-store"
import { MAX_UPLOAD_BYTES, STORED_ID_RE } from "@/lib/uploads"

/** Almacén simulado en memoria, con o sin subida directa. */
function memStore(direct: boolean) {
  const files = new Map<string, Buffer>()
  const calls: string[] = []
  const store: UploadStore = {
    kind: direct ? "supabase" : "disk",
    prepare: async (o, id) => (calls.push(`prepare:${o}/${id}`), direct ? { method: "PUT" as const, url: `https://x.supabase.co/sign/${o}/${id}?token=T`, headers: { "x-upsert": "false" } } : null),
    put: async (o, id, d) => void (calls.push(`put:${o}/${id}`), files.set(`${o}/${id}`, d)),
    get: async (o, id) => files.get(`${o}/${id}`) ?? null,
    remove: async (o, id) => void (calls.push(`remove:${o}/${id}`), files.delete(`${o}/${id}`)),
    sweep: async () => 0,
  }
  return { store, files, calls }
}
const json = (body: unknown) => new Request("http://x/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })

describe("POST /api/upload · preparar la subida directa (producción)", () => {
  beforeEach(() => void (user.id = "user-ana"))
  afterEach(() => setUploadStoreForTests(null))

  it("un CV de 8,7 MB (más de lo que admite una función de Vercel) se prepara para subir DIRECTO, sin pasar por la ruta", async () => {
    const m = memStore(true)
    setUploadStoreForTests(m.store)
    const r = await POST(json({ name: "mi-cv.pdf", size: 8.7 * 1024 * 1024 }))
    expect(r.status).toBe(201)
    const b = await r.json()
    expect(b.id).toMatch(STORED_ID_RE)
    expect(b).toMatchObject({ name: "mi-cv.pdf", type: "PDF", upload: { method: "PUT" } })
    expect(b.upload.url).toContain(`/sign/user-ana/${b.id}`) // en la carpeta de SU dueño
    expect(m.files.size).toBe(0) // la ruta no recibió ni un byte del archivo
    expect(r.headers.get("cache-control")).toBe("no-store")
  })
  it("en tu Mac (disco) no hay subida directa: `upload` es null y el cliente manda el archivo por la ruta", async () => {
    setUploadStoreForTests(memStore(false).store)
    const b = await (await POST(json({ name: "cv.docx", size: 1000 }))).json()
    expect(b.upload).toBeNull()
  })
  it("rechaza lo que no sirve ANTES de subir: vacío, de más de 10 MB, formato no admitido, cuerpo roto", async () => {
    setUploadStoreForTests(memStore(true).store)
    expect((await POST(json({ name: "cv.pdf", size: 0 }))).status).toBe(415)
    const big = await POST(json({ name: "cv.pdf", size: MAX_UPLOAD_BYTES + 1 }))
    expect(big.status).toBe(413)
    expect((await big.json()).error).toMatch(/máximo/)
    expect((await POST(json({ name: "virus.exe", size: 10 }))).status).toBe(415)
    expect((await POST(json({ name: 5, size: "x" }))).status).toBe(400)
    expect((await POST(new Request("http://x/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{no es json" }))).status).toBe(400)
  })
  it("sin persona (scripts de banco) el dueño es «bench»; nunca el de otra persona", async () => {
    user.id = null
    const m = memStore(true)
    setUploadStoreForTests(m.store)
    const b = await (await POST(json({ name: "cv.pdf", size: 10 }))).json()
    expect(b.upload.url).toContain("/sign/bench/")
  })
  it("si el almacén falla al preparar, responde un error claro (no un 500 mudo)", async () => {
    const m = memStore(true)
    m.store.prepare = async () => {
      throw new Error("Supabase caído")
    }
    setUploadStoreForTests(m.store)
    const r = await POST(json({ name: "cv.pdf", size: 10 }))
    expect(r.status).toBe(500)
    expect((await r.json()).error).toMatch(/preparar la subida/)
  })
})

describe("POST/DELETE /api/upload · por la propia ruta (tu Mac y los scripts)", () => {
  afterEach(() => setUploadStoreForTests(null))
  it("multipart: guarda en el almacén del dueño; DELETE solo borra lo suyo", async () => {
    const m = memStore(false)
    setUploadStoreForTests(m.store)
    const form = new FormData()
    form.append("file", new File([Buffer.from("contenido del cv")], "cv.txt", { type: "text/plain" }))
    const r = await POST(new Request("http://x/api/upload", { method: "POST", body: form }))
    expect(r.status).toBe(201)
    const { id } = await r.json()
    expect(m.files.get(`user-ana/${id}`)?.toString()).toBe("contenido del cv")

    user.id = "user-beto"
    expect((await DELETE(new Request(`http://x/api/upload?id=${id}`, { method: "DELETE" }))).status).toBe(204)
    expect(m.files.has(`user-ana/${id}`)).toBe(true) // el borrado de Beto no tocó el archivo de Ana
    user.id = "user-ana"
    await DELETE(new Request(`http://x/api/upload?id=${id}`, { method: "DELETE" }))
    expect(m.files.size).toBe(0)
  })
  it("un id con ../ no se acepta", async () => {
    setUploadStoreForTests(memStore(false).store)
    expect((await DELETE(new Request("http://x/api/upload?id=../../etc/passwd", { method: "DELETE" }))).status).toBe(400)
  })
})

describe("GET /api/upload · el archivo original, para la extensión de formularios", () => {
  const ID = "11111111-1111-4111-8111-111111111111.pdf"
  const get = (id: string) => GET(new Request(`http://x/api/upload?id=${id}`))
  beforeEach(() => void (user.id = "user-ana"))
  afterEach(() => setUploadStoreForTests(null))

  it("entrega los bytes del PDF a su dueño, sin caché", async () => {
    const m = memStore(false)
    m.files.set(`user-ana/${ID}`, Buffer.from("%PDF-mio"))
    setUploadStoreForTests(m.store)
    const r = await get(ID)
    expect(r.status).toBe(200)
    expect(r.headers.get("content-type")).toBe("application/pdf")
    expect(r.headers.get("cache-control")).toBe("no-store")
    expect(Buffer.from(await r.arrayBuffer()).toString()).toBe("%PDF-mio")
  })
  it("otra persona no lo ve (la carpeta es la de su sesión) y lo vencido da 404", async () => {
    const m = memStore(false)
    m.files.set(`user-ana/${ID}`, Buffer.from("%PDF-mio"))
    setUploadStoreForTests(m.store)
    user.id = "user-luis"
    expect((await get(ID)).status).toBe(404)
  })
  it("rechaza ids inválidos y tipos que la extensión no puede adjuntar", async () => {
    setUploadStoreForTests(memStore(false).store)
    expect((await get("../../etc/passwd")).status).toBe(400)
    expect((await get("11111111-1111-4111-8111-111111111111.txt")).status).toBe(415)
  })
})
