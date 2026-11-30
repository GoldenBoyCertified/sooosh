import { mkdir, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { createClient } from "@supabase/supabase-js"

/**
 * Almacén TEMPORAL del archivo de CV mientras se lee (30-nov-2026). Por qué existe: en Vercel el disco es de solo lectura y, además, una función
 * no acepta cuerpos de más de ~4,5 MB (medido: 5 MB → 413 `FUNCTION_PAYLOAD_TOO_LARGE`), así que el archivo NO puede pasar por nuestras rutas.
 * En producción el navegador lo sube DIRECTO a un cubo privado de Supabase Storage con una URL firmada de un solo uso; la app lo lee desde ahí.
 *   · `disk`: tu Mac (desarrollo y pruebas): `data/uploads`, como siempre.
 *   · `supabase`: producción (cubo privado `cv-uploads`, sin políticas: solo la clave de servicio lo toca). Cada archivo vive en la carpeta de su dueño.
 * No es la «copia en la cuenta» (esa solo guarda el CV ya validado): es un archivo de trabajo que se borra al reemplazar o quitar el CV y, como red de
 * seguridad, una tarea lo borra a las 24 h (`sweep`).
 */
export const UPLOAD_BUCKET = "cv-uploads"
/** Cuánto vive un archivo de trabajo si la persona no lo reemplaza ni lo quita. */
export const UPLOAD_TTL_MS = 24 * 3600 * 1000

export type UploadTarget = { method: "PUT"; url: string; headers: Record<string, string> }

export interface UploadStore {
  readonly kind: "disk" | "supabase"
  /** Subida directa del navegador (solo `supabase`); `null` si el archivo debe viajar por la propia ruta. */
  prepare(owner: string, id: string, contentType: string): Promise<UploadTarget | null>
  put(owner: string, id: string, data: Buffer): Promise<void>
  /** El archivo, o `null` si ya no está. */
  get(owner: string, id: string): Promise<Buffer | null>
  remove(owner: string, id: string): Promise<void>
  /** Borra lo que lleve más de `maxAgeMs`; devuelve cuántos. */
  sweep(maxAgeMs: number, now?: number): Promise<number>
}

/** El dueño se usa como carpeta: solo letras, números y guiones (un id de Supabase Auth, o «bench»/«anon»). */
export const safeOwner = (owner: string) => owner.replace(/[^a-zA-Z0-9-]/g, "").slice(0, 64) || "anon"

export function diskStore(dir = path.join(process.cwd(), "data", "uploads")): UploadStore {
  return {
    kind: "disk",
    prepare: async () => null,
    put: async (_o, id, data) => {
      await mkdir(dir, { recursive: true })
      await writeFile(path.join(dir, id), data)
    },
    get: async (_o, id) => readFile(path.join(dir, id)).catch(() => null),
    remove: async (_o, id) => {
      await unlink(path.join(dir, id)).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== "ENOENT") throw e
      })
    },
    sweep: async (maxAgeMs, now = Date.now()) => {
      let n = 0
      for (const f of await readdir(dir).catch(() => [] as string[])) {
        const p = path.join(dir, f)
        if (now - (await stat(p)).mtimeMs <= maxAgeMs) continue
        if (await unlink(p).then(() => true, () => false)) n++
      }
      return n
    },
  }
}

type StorageClient = ReturnType<typeof createClient>["storage"]

export function supabaseStore(storage: StorageClient, publishableKey = ""): UploadStore {
  const bucket = () => storage.from(UPLOAD_BUCKET)
  const key = (owner: string, id: string) => `${safeOwner(owner)}/${id}`
  return {
    kind: "supabase",
    prepare: async (owner, id, contentType) => {
      const { data, error } = await bucket().createSignedUploadUrl(key(owner, id))
      if (error || !data) throw new Error(`No se pudo preparar la subida: ${error?.message ?? "sin respuesta"}`)
      // La URL firmada ya autoriza la subida (un solo archivo, esa ruta, 2 h): el navegador solo añade el tipo y que no se sobrescriba.
      return { method: "PUT", url: data.signedUrl, headers: { "content-type": contentType, "x-upsert": "false", ...(publishableKey ? { apikey: publishableKey } : {}) } }
    },
    put: async (owner, id, data) => {
      const { error } = await bucket().upload(key(owner, id), data, { upsert: true, contentType: "application/octet-stream" })
      if (error) throw new Error(error.message)
    },
    get: async (owner, id) => {
      const { data, error } = await bucket().download(key(owner, id))
      if (error || !data) return null
      return Buffer.from(await data.arrayBuffer())
    },
    remove: async (owner, id) => {
      const { error } = await bucket().remove([key(owner, id)])
      if (error) throw new Error(error.message)
    },
    sweep: async (maxAgeMs, now = Date.now()) => {
      const old: string[] = []
      const { data: owners } = await bucket().list("", { limit: 1000 })
      for (const o of owners ?? []) {
        const { data: files } = await bucket().list(o.name, { limit: 1000 })
        for (const f of files ?? []) if (f.created_at && now - new Date(f.created_at).getTime() > maxAgeMs) old.push(`${o.name}/${f.name}`)
      }
      if (old.length) {
        const { error } = await bucket().remove(old)
        if (error) throw new Error(error.message)
      }
      return old.length
    },
  }
}

let override: UploadStore | null = null
/** Solo pruebas: cambia el almacén (`null` vuelve al normal). */
export const setUploadStoreForTests = (s: UploadStore | null) => void (override = s)

/** `UPLOAD_STORE=disk|supabase` lo fuerza; si no, Vercel usa `supabase` y tu Mac `disk`. */
export function uploadStoreKind(env: Record<string, string | undefined> = process.env): "disk" | "supabase" {
  const f = env.UPLOAD_STORE
  if (f === "disk" || f === "supabase") return f
  return env.VERCEL ? "supabase" : "disk"
}

export function getUploadStore(): UploadStore {
  if (override) return override
  if (uploadStoreKind() === "disk") return diskStore()
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY
  if (!url || !secret) throw new Error("Falta NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY para guardar el archivo.")
  return supabaseStore(createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } }).storage, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
}
