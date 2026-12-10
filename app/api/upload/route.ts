import { randomUUID } from "node:crypto"
import { after, NextResponse } from "next/server"
import { getCurrentUser } from "@/lib/auth/session"
import { getUploadStore, UPLOAD_TTL_MS } from "@/lib/upload-store"
import {
  getExtension,
  STORED_ID_RE,
  validateFile,
  type UploadedFile,
} from "@/lib/uploads"

/** Dueño del archivo: la persona con sesión (los scripts de banco entran sin persona y comparten «bench»). */
const ownerOf = async () => (await getCurrentUser().catch(() => null))?.id ?? "bench"

/** Limpieza de archivos de trabajo vencidos (24 h): sin tarea aparte ni claves extra, se hace de pasada, como mucho una vez por hora y por instancia, DESPUÉS de responder. */
let lastSweep = 0
const sweepSoon = (store: ReturnType<typeof getUploadStore>) => {
  if (Date.now() - lastSweep < 3600_000) return
  lastSweep = Date.now()
  try {
    after(() => store.sweep(UPLOAD_TTL_MS).catch((e) => console.error("[upload/sweep]", e)))
  } catch {
    /* fuera de una petición (pruebas): no hay nada que programar */
  }
}

const fail = (error: string, status: number) => NextResponse.json({ error }, { status })

/**
 * Subida del CV. Dos formas:
 *  · JSON `{ name, size }` → prepara la subida DIRECTA a Supabase Storage (producción: Vercel no admite cuerpos de más de ~4,5 MB) y devuelve
 *    `{ id, name, size, type, upload: { method, url, headers } }`; si el almacén es el disco (tu Mac), `upload` es `null` y el archivo se manda como multipart.
 *  · multipart `file` → el archivo viaja por esta ruta y se guarda en el almacén (tu Mac y los scripts de banco).
 */
export async function POST(request: Request) {
  const store = getUploadStore()
  const owner = await ownerOf()
  sweepSoon(store)

  if ((request.headers.get("content-type") ?? "").includes("application/json")) {
    const meta = (await request.json().catch(() => null)) as { name?: unknown; size?: unknown } | null
    if (typeof meta?.name !== "string" || typeof meta.size !== "number") return fail("Solicitud inválida.", 400)
    const error = validateFile({ name: meta.name, size: meta.size })
    if (error) return fail(error, error.startsWith("Pesa") ? 413 : 415)
    const ext = getExtension(meta.name)
    const id = `${randomUUID()}.${ext}`
    try {
      const upload = await store.prepare(owner, id, "application/octet-stream")
      const body = { id, name: meta.name, size: meta.size, type: ext.toUpperCase(), upload }
      return NextResponse.json(body, { status: 201, headers: { "Cache-Control": "no-store" } })
    } catch (e) {
      console.error("[upload/prepare]", e)
      return fail("No se pudo preparar la subida. Inténtalo de nuevo.", 500)
    }
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return fail("Solicitud inválida.", 400)
  }

  const file = form.get("file")
  if (!(file instanceof File)) return fail("No se recibió ningún archivo.", 400)

  const error = validateFile(file)
  if (error) return fail(error, error.startsWith("Pesa") ? 413 : 415)

  const ext = getExtension(file.name)
  const id = `${randomUUID()}.${ext}`

  try {
    await store.put(owner, id, Buffer.from(await file.arrayBuffer()))
  } catch (e) {
    console.error("[upload/put]", e)
    return fail("No se pudo guardar el archivo.", 500)
  }

  const body: UploadedFile = { id, name: file.name, size: file.size, type: ext.toUpperCase() }
  return NextResponse.json(body, { status: 201 })
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!STORED_ID_RE.test(id)) return fail("Identificador inválido.", 400)
  try {
    await getUploadStore().remove(await ownerOf(), id)
  } catch (e) {
    console.error("[upload/remove]", e)
    return fail("No se pudo eliminar el archivo.", 500)
  }
  return new NextResponse(null, { status: 204 })
}

const MIME_BY_EXT: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

/**
 * El archivo original de la persona, mientras siga en el almacén de trabajo (hasta 24 h): lo usa «Conectar» para entregárselo a la extensión de formularios.
 * Solo lo lee su dueño (la carpeta es la de su sesión) y solo PDF, DOC o DOCX (lo que la extensión puede adjuntar). Si ya no está, 404.
 */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? ""
  if (!STORED_ID_RE.test(id)) return fail("Identificador inválido.", 400)
  const mime = MIME_BY_EXT[getExtension(id)]
  if (!mime) return fail("Ese tipo de archivo no se puede adjuntar.", 415)
  const data = await getUploadStore().get(await ownerOf(), id).catch(() => null)
  if (!data) return fail("El archivo ya no está guardado.", 404)
  return new NextResponse(new Uint8Array(data), { headers: { "content-type": mime, "cache-control": "no-store" } })
}
