import { sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { MAX_POSTED_DAYS } from "./ingest"

/**
 * Vencimiento de ofertas que las fuentes parciales nunca cierran por «dejar de aparecer» (portales y fuentes remotas se leen por trozos):
 *  · vigencia declarada vencida (`valid_through` pasado);
 *  · fuentes remotas: no vistas en 21 días (se vuelven a leer cada día);
 *  · portales: más de 60 días desde que se publicaron (solo se leen las nuevas, así que no se «ven» de nuevo);
 *  · fuentes completas (Get on Board, empresas por tablero): no vistas en 10 días. Si una fuente falla o se desactiva, sus ofertas ya no se confirman: Ashby y Workable
 *    pasaron 9 días en error con sus ofertas «activas» (INCIDENTES.md, 28-nov-2026).
 * Las ofertas cerradas se conservan CLOSED_KEEP_DAYS días (se pueden reabrir si la fuente las vuelve a traer); pasado ese plazo se borran para no llenar la base gratuita (Juan, 11-dic-2026). Las ocultas por la persona no se tocan; lo guardado en «Mis ofertas» vive aparte (`tracked_offers`).
 */
export const REMOTE_STALE_DAYS = 21
export const PORTAL_MAX_AGE_DAYS = 60
export const SOURCE_STALE_DAYS = 10
export const CLOSED_KEEP_DAYS = 14

export async function expireStale(db: Db): Promise<{ vencidas: number; remotas: number; portales: number; fuentes: number; borradas: number; antiguas: number }> {
  const count = (r: unknown) => (Array.isArray(r) ? r.length : ((r as { rowCount?: number }).rowCount ?? 0))
  const vencidas = count(await db.execute(sql`update public.jobs set status = 'cerrada', embedding = null where status = 'activa' and valid_through is not null and valid_through < now() returning id`))
  const remotas = count(await db.execute(sql`update public.jobs set status = 'cerrada', embedding = null where status = 'activa' and source_key like 'remote:%' and coalesce(last_seen_at, created_at) < now() - make_interval(days => ${REMOTE_STALE_DAYS}) returning id`))
  const portales = count(await db.execute(sql`update public.jobs set status = 'cerrada', embedding = null where status = 'activa' and source_key like 'portal:%' and source_key <> 'portal:buk' and coalesce(posted_at, created_at) < now() - make_interval(days => ${PORTAL_MAX_AGE_DAYS}) returning id`))
  // Fuentes completas que se leen en cada ciclo (se cierran por «dejar de aparecer» cuando funcionan): si llevan más de N días sin verse, la fuente está caída.
  const fuentes = count(await db.execute(sql`update public.jobs set status = 'cerrada', embedding = null where status = 'activa' and source_key is not null and (source_key not like 'portal:%' or source_key = 'portal:buk') and source_key not like 'remote:%' and coalesce(last_seen_at, created_at) < now() - make_interval(days => ${SOURCE_STALE_DAYS}) returning id`))
  const antiguas = count(await db.execute(sql`update public.jobs set status = 'cerrada', embedding = null where status = 'activa' and posted_at is not null and not (source_key = 'portal:buk' or (source_key like '%:%' and source_key not like 'portal:%' and source_key not like 'remote:%')) and posted_at < now() - make_interval(days => ${MAX_POSTED_DAYS}) returning id`))
  // Borrado de lo cerrado hace más de 14 días (la fecha de cierre ≈ la última vez que se vio). Primero sus coincidencias de alertas; la tabla de estructurado se borra en cascada.
  const old = sql`select id from public.jobs where status = 'cerrada' and coalesce(last_seen_at, created_at) < now() - make_interval(days => ${CLOSED_KEEP_DAYS})`
  await db.execute(sql`delete from public.alert_matches where job_id in (${old})`)
  const borradas = count(await db.execute(sql`delete from public.jobs where id in (${old}) returning id`))
  return { vencidas, remotas, portales, fuentes, borradas, antiguas }
}
