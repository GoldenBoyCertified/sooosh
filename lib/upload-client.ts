import type { UploadTarget } from "@/lib/upload-store"
import type { UploadedFile } from "@/lib/uploads"

/**
 * Sube el archivo del CV (navegador). Primero pide a `/api/upload` que prepare la subida:
 *  · en producción devuelve una URL firmada de Supabase Storage y el archivo va DIRECTO ahí (Vercel no admite cuerpos de más de ~4,5 MB);
 *  · en tu Mac devuelve `upload: null` y el archivo viaja como multipart por la propia ruta.
 * Los errores de red se reintentan (la subida desde el móvil se corta con facilidad); los rechazos del servidor no.
 */
const NETWORK_RETRIES = 2

class Rejected extends Error {}

function xhrSend(method: string, url: string, body: XMLHttpRequestBodyInit, headers: Record<string, string>, onProgress: ((pct: number) => void) | undefined, signal?: AbortSignal): Promise<{ status: number; json: unknown; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, url)
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(Math.round((e.loaded / e.total) * 100))
    }
    xhr.onload = () => {
      let json: unknown = null
      try {
        json = JSON.parse(xhr.responseText)
      } catch {
        /* no era JSON */
      }
      resolve({ status: xhr.status, json, text: xhr.responseText })
    }
    xhr.onerror = () => reject(new Error("Sin conexión con el servidor. Inténtalo de nuevo."))
    xhr.onabort = () => reject(new DOMException("Subida cancelada.", "AbortError"))
    signal?.addEventListener("abort", () => xhr.abort(), { once: true })
    xhr.send(body)
  })
}

async function withRetries<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run()
    } catch (e) {
      if (e instanceof Rejected || (e as Error).name === "AbortError" || attempt >= NETWORK_RETRIES) throw e
      await new Promise((r) => setTimeout(r, 600 * (attempt + 1)))
    }
  }
}

export async function uploadCvFile(file: File, opts: { onProgress?: (pct: number) => void; signal?: AbortSignal } = {}): Promise<UploadedFile> {
  const init = await fetch("/api/upload", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size }), signal: opts.signal })
  const meta = (await init.json().catch(() => ({}))) as Partial<UploadedFile> & { upload?: UploadTarget | null; error?: string }
  if (!init.ok) throw new Error(meta.error ?? "No se pudo subir el archivo.")

  if (!meta.upload) {
    // Almacén en disco (tu Mac): el archivo viaja por la propia ruta.
    return withRetries(async () => {
      const body = new FormData()
      body.append("file", file)
      const r = await xhrSend("POST", "/api/upload", body, {}, opts.onProgress, opts.signal)
      if (r.status < 200 || r.status >= 300) throw new Rejected(((r.json as { error?: string } | null)?.error) ?? "No se pudo subir el archivo.")
      return r.json as UploadedFile
    })
  }

  const target = meta.upload
  await withRetries(async () => {
    const r = await xhrSend(target.method, target.url, file, target.headers, opts.onProgress, opts.signal)
    if (r.status < 200 || r.status >= 300) throw new Rejected(r.status === 413 ? "El archivo es demasiado grande." : "No se pudo subir el archivo. Inténtalo de nuevo.")
  })
  return { id: meta.id!, name: meta.name!, size: meta.size!, type: meta.type! }
}
