import { sql } from "drizzle-orm"
import { getDb, type Db } from "@/lib/db"
import { withDbTimeout } from "@/lib/db/timeout"
import { createLimiter } from "./rate-limit"

/**
 * Límite de peticiones COMPARTIDO entre todas las instancias del servidor (tabla `rate_limits`, una fila por clave y minuto). El límite en memoria de `rate-limit.ts`
 * cuenta por instancia y en Vercel hay varias: sirve de primera barrera (no cuesta nada) y este es el que de verdad hace cumplir la cuota en las rutas pesadas y las públicas.
 * Si la base no responde en 1,5 s NO se bloquea a nadie (falla abierto): un límite caído no debe tumbar la app.
 */
export type Hit = { ok: true } | { ok: false; retryAfterSeconds: number }

export async function sharedHit(key: string, max: number, db: Db = getDb(), timeoutMs = 1500): Promise<Hit> {
  try {
    const rows = (await withDbTimeout(
      db.execute(sql`
        insert into public.rate_limits (key, window_start, n)
        values (${key}, to_timestamp(floor(extract(epoch from now()) / 60) * 60), 1)
        on conflict (key, window_start) do update set n = public.rate_limits.n + 1
        returning n, 60 - (extract(epoch from now())::int % 60) as wait`),
      timeoutMs,
    )) as unknown as { n: number; wait: number }[] | { rows: { n: number; wait: number }[] }
    const row = (Array.isArray(rows) ? rows : rows.rows)[0]
    return !row || row.n <= max ? { ok: true } : { ok: false, retryAfterSeconds: Math.max(1, Number(row.wait)) }
  } catch {
    return { ok: true }
  }
}

/** Primero el límite en memoria (gratis) y, si pasa, el compartido. */
export function createSharedLimiter() {
  const local = createLimiter()
  return async function hit(key: string, max: number): Promise<Hit> {
    const first = local(key, max)
    if (!first.ok) return first
    return sharedHit(key, max)
  }
}

/** Borra los contadores de más de una hora (los llama la sincronización). */
export async function purgeRateLimits(db: Db): Promise<void> {
  await db.execute(sql`delete from public.rate_limits where window_start < now() - interval '1 hour'`)
}
