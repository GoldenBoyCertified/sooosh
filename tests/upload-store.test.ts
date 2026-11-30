import { mkdtempSync, rmSync, utimesSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import { diskStore, safeOwner, supabaseStore, uploadStoreKind, UPLOAD_BUCKET, UPLOAD_TTL_MS } from "@/lib/upload-store"

/** Cliente de Storage de Supabase simulado, en memoria: guarda por ruta y respeta las mismas formas de respuesta. */
function fakeStorage() {
  const files = new Map<string, { data: Buffer; created_at: string }>()
  const calls: string[] = []
  const api = {
    createSignedUploadUrl: async (p: string) => (calls.push(`sign:${p}`), { data: { signedUrl: `https://x.supabase.co/storage/v1/object/upload/sign/${UPLOAD_BUCKET}/${p}?token=T`, path: p, token: "T" }, error: null }),
    upload: async (p: string, d: Buffer) => (files.set(p, { data: d, created_at: new Date().toISOString() }), { data: {}, error: null }),
    download: async (p: string) => {
      const f = files.get(p)
      return f ? { data: new Blob([new Uint8Array(f.data)]), error: null } : { data: null, error: { message: "Object not found" } }
    },
    remove: async (ps: string[]) => (ps.forEach((p) => files.delete(p)), { data: [], error: null }),
    list: async (folder: string) => {
      if (!folder) return { data: [...new Set([...files.keys()].map((k) => k.split("/")[0]))].map((name) => ({ name, id: null })), error: null }
      return { data: [...files].filter(([k]) => k.startsWith(`${folder}/`)).map(([k, v]) => ({ name: k.slice(folder.length + 1), id: "1", created_at: v.created_at })), error: null }
    },
  }
  const storage = { from: (b: string) => (b === UPLOAD_BUCKET ? api : (() => { throw new Error(`cubo inesperado ${b}`) })()) } as never
  return { storage, files, calls }
}

describe("almacén temporal del CV · Supabase Storage (producción)", () => {
  it("prepara una subida directa: URL firmada, tipo y sin sobrescribir; el archivo vive en la carpeta de su dueño", async () => {
    const { storage, calls } = fakeStorage()
    const s = supabaseStore(storage, "pk_pub")
    const t = await s.prepare("user-1", "a.pdf", "application/octet-stream")
    expect(t).toMatchObject({ method: "PUT", headers: { "content-type": "application/octet-stream", "x-upsert": "false", apikey: "pk_pub" } })
    expect(t!.url).toContain(`/object/upload/sign/${UPLOAD_BUCKET}/user-1/a.pdf?token=`)
    expect(calls).toEqual(["sign:user-1/a.pdf"])
  })
  it("guarda, lee y borra; leer lo que no está da null (no lanza)", async () => {
    const s = supabaseStore(fakeStorage().storage)
    await s.put("u", "a.pdf", Buffer.from("hola"))
    expect((await s.get("u", "a.pdf"))?.toString()).toBe("hola")
    await s.remove("u", "a.pdf")
    expect(await s.get("u", "a.pdf")).toBeNull()
  })
  it("una persona NO puede leer ni borrar el archivo de otra, aunque conozca el id", async () => {
    const s = supabaseStore(fakeStorage().storage)
    await s.put("ana", "a.pdf", Buffer.from("secreto"))
    expect(await s.get("beto", "a.pdf")).toBeNull()
    await s.remove("beto", "a.pdf")
    expect((await s.get("ana", "a.pdf"))?.toString()).toBe("secreto")
  })
  it("el dueño no puede escapar de su carpeta (../, barras, caracteres raros)", async () => {
    expect(safeOwner("../otra/carpeta")).toBe("otracarpeta")
    expect(safeOwner("")).toBe("anon")
    const { storage, files } = fakeStorage()
    await supabaseStore(storage).put("../../x", "a.pdf", Buffer.from("1"))
    expect([...files.keys()]).toEqual(["x/a.pdf"])
  })
  it("la limpieza borra solo lo que pasó de 24 h", async () => {
    const { storage, files } = fakeStorage()
    const s = supabaseStore(storage)
    await s.put("u", "viejo.pdf", Buffer.from("1"))
    await s.put("u", "nuevo.pdf", Buffer.from("2"))
    files.get("u/viejo.pdf")!.created_at = new Date(Date.now() - UPLOAD_TTL_MS - 60_000).toISOString()
    expect(await s.sweep(UPLOAD_TTL_MS)).toBe(1)
    expect([...files.keys()]).toEqual(["u/nuevo.pdf"])
    expect(await s.sweep(UPLOAD_TTL_MS)).toBe(0)
  })
})

describe("almacén temporal del CV · disco (tu Mac)", () => {
  let dir: string
  beforeEach(() => void (dir = mkdtempSync(path.join(tmpdir(), "up-"))))
  afterEach(() => rmSync(dir, { recursive: true, force: true }))
  it("guarda, lee y borra en la carpeta; no hay subida directa", async () => {
    const s = diskStore(path.join(dir, "uploads")) // la carpeta aún no existe: se crea
    expect(await s.prepare("u", "a.pdf", "x")).toBeNull()
    await s.put("u", "a.pdf", Buffer.from("hola"))
    expect((await s.get("u", "a.pdf"))?.toString()).toBe("hola")
    await s.remove("u", "a.pdf")
    await s.remove("u", "a.pdf") // borrar dos veces no falla
    expect(await s.get("u", "a.pdf")).toBeNull()
  })
  it("la limpieza borra por antigüedad", async () => {
    const s = diskStore(dir)
    await s.put("u", "viejo.pdf", Buffer.from("1"))
    await s.put("u", "nuevo.pdf", Buffer.from("2"))
    const old = new Date(Date.now() - UPLOAD_TTL_MS - 60_000)
    utimesSync(path.join(dir, "viejo.pdf"), old, old)
    expect(await s.sweep(UPLOAD_TTL_MS)).toBe(1)
    expect(await s.get("u", "nuevo.pdf")).not.toBeNull()
  })
})

describe("qué almacén se usa", () => {
  it("Vercel usa Supabase; tu Mac, el disco; UPLOAD_STORE lo fuerza", () => {
    expect(uploadStoreKind({})).toBe("disk")
    expect(uploadStoreKind({ VERCEL: "1" })).toBe("supabase")
    expect(uploadStoreKind({ UPLOAD_STORE: "supabase" })).toBe("supabase")
    expect(uploadStoreKind({ VERCEL: "1", UPLOAD_STORE: "disk" })).toBe("disk")
    expect(uploadStoreKind({ UPLOAD_STORE: "otra-cosa" })).toBe("disk")
  })
})
