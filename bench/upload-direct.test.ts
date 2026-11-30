import { readFileSync } from "node:fs"
import path from "node:path"
import { createClient } from "@supabase/supabase-js"
import { expect, it } from "vitest"
import { supabaseStore, UPLOAD_BUCKET } from "@/lib/upload-store"

/**
 * Integración REAL con el cubo `cv-uploads` de Supabase (no simulado), con un CV real pesado (BENCH_BIG_FILE, p. ej. el PDF de 8,7 MB que Vercel no deja pasar por una función):
 * 1) el servidor firma la subida; 2) el «navegador» sube con EXACTAMENTE las cabeceras que devuelve la app; 3) el servidor lo lee idéntico byte a byte;
 * 4) con la clave PÚBLICA (la del navegador) NO se puede leer ni listar; 5) una segunda subida a la misma ruta se rechaza; 6) se borra y deja de existir.
 * Mide cuánto tarda cada paso. Resultado a docs/BENCHMARKS.md.
 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const secret = process.env.SUPABASE_SECRET_KEY!
const pub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
const FILE = process.env.BENCH_BIG_FILE ?? path.join("Pruebas VC", "juan-buitrago-cv.pdf")

it("subida directa y lectura desde el almacén real", async () => {
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  const store = supabaseStore(admin.storage, pub)
  const bytes = readFileSync(FILE)
  const id = `${crypto.randomUUID()}.pdf`
  const owner = "bench-integracion"
  const t: Record<string, number> = {}
  const lap = (k: string, t0: number) => void (t[k] = Date.now() - t0)
  try {
    let t0 = Date.now()
    const target = await store.prepare(owner, id, "application/octet-stream")
    lap("firmar", t0)
    expect(target).not.toBeNull()

    t0 = Date.now()
    const up = await fetch(target!.url, { method: target!.method, headers: target!.headers, body: new Uint8Array(bytes) })
    lap("subir", t0)
    expect(up.status, await up.clone().text()).toBeLessThan(300)

    t0 = Date.now()
    const back = await store.get(owner, id)
    lap("leer", t0)
    expect(back).not.toBeNull()
    expect(Buffer.compare(back!, bytes)).toBe(0) // idéntico byte a byte

    // la clave pública (navegador) no puede ni leer ni listar
    const anon = createClient(url, pub, { auth: { persistSession: false } })
    const dl = await anon.storage.from(UPLOAD_BUCKET).download(`${owner}/${id}`)
    expect(dl.data).toBeNull()
    const ls = await anon.storage.from(UPLOAD_BUCKET).list(owner)
    expect(ls.data ?? []).toHaveLength(0)

    // la URL firmada es de un solo uso: no deja sobrescribir
    const again = await fetch(target!.url, { method: target!.method, headers: target!.headers, body: new Uint8Array([1, 2, 3]) })
    expect(again.status).toBeGreaterThanOrEqual(400)
    expect(Buffer.compare((await store.get(owner, id))!, bytes)).toBe(0)

    t0 = Date.now()
    await store.remove(owner, id)
    lap("borrar", t0)
    expect(await store.get(owner, id)).toBeNull()
    console.log("INTEGRACIÓN", JSON.stringify({ bytes: bytes.length, ms: t }))
  } finally {
    await store.remove(owner, id).catch(() => {})
  }
}, 120_000)
