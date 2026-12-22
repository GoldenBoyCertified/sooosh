/**
 * GET compartido del navegador: varias partes de la pantalla (y el doble montaje de React en desarrollo) piden lo mismo a la vez; aquí comparten UNA petición.
 * Dentro de `ttlMs` la respuesta se reutiliza; `fresh: true` fuerza una nueva (tras guardar, quitar o mover). Solo para lecturas de la propia persona.
 */
const inflight = new Map<string, { at: number; p: Promise<{ ok: boolean; status: number; body: string }> }>()

export async function sharedGet<T>(url: string, opts: { ttlMs?: number; fresh?: boolean } = {}): Promise<{ ok: boolean; status: number; data: T | null }> {
  const ttl = opts.ttlMs ?? 3000
  const hit = inflight.get(url)
  let entry = hit
  if (!entry || opts.fresh || Date.now() - entry.at > ttl) {
    const p = fetch(url, { cache: "no-store" }).then(async (r) => ({ ok: r.ok, status: r.status, body: await r.text() }))
    entry = { at: Date.now(), p }
    inflight.set(url, entry)
    // Un fallo no se queda guardado: el siguiente intento vuelve a pedir.
    p.then((r) => !r.ok && inflight.get(url) === entry && inflight.delete(url)).catch(() => inflight.get(url) === entry && inflight.delete(url))
  }
  const r = await entry.p
  let data: T | null = null
  try { data = JSON.parse(r.body) as T } catch { /* respuesta que no es JSON */ }
  return { ok: r.ok, status: r.status, data }
}

/** Olvida lo guardado de una dirección (la próxima lectura va al servidor). */
export const forgetShared = (url: string) => void inflight.delete(url)
