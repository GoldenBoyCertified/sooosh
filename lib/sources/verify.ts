import { sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { probeOfferLink, siteOf, type Verdict } from "@/lib/tracking/liveness"

/**
 * Verificación automática de las ofertas del buscador (Juan, 28-dic-2026: «revisar ofertas fantasma con un cron… uno por uno»). Sin IA y sin costo: abre el enlace público de
 * cada oferta sospechosa con el mismo revisor de «Mis ofertas» (`probeOfferLink`) y cierra las que de verdad ya no existen.
 *
 *  · A quién revisa: ofertas activas que llevan ≥ MIN_AGE_DAYS publicadas o cuya empresa ya cerró copias del mismo cargo; las más viejas y las nunca revisadas primero.
 *  · Cuánto por corrida: BATCH ofertas, a lo sumo PER_SITE por sitio, sitios en paralelo y una pausa entre peticiones al mismo sitio. Medido el 28-dic-2026: con 60 por corrida y 3 por sitio, 5.375 ofertas activas nunca se habían revisado y en muestras de ≥21 días estaban muertas el 100 % de Magneto, el 67 % de Infoempleo, el 53 % de LUK y el 40 % de Chiletrabajos.
 *  · Nunca cierra por una sola señal: hacen falta DOS revisiones seguidas con señal de cierre (la propia página declarando que venció cierra a la primera).
 *  · «No se pudo verificar» (sitio con inicio de sesión, 403, sin JavaScript) NO cuenta ni a favor ni en contra: solo se anota la fecha para no reintentar de inmediato.
 *  · Himalayas devuelve 403 a todo lo que no sea un navegador (13 de 13 en la muestra): se vuelve a leer cada día y se cierra a los 21 días sin verse.
 *  · LinkedIn e Indeed no se tocan (piden sesión y sus condiciones lo impiden): a esas fuentes las cierra su propio ciclo de lectura.
 */
export const MIN_AGE_DAYS = 7
/** Los portales (Magneto, Luk, Infoempleo…) no cierran por ausencia y sus avisos viven poco (mediana 6,5–9 días y el 25 % muere antes de 3,6–4,8; medido el 30-dic-2026): se revisan desde los 2 días y cada 3. */
export const PORTAL_MIN_AGE_DAYS = 2
export const PORTAL_RECHECK_DAYS = 3
export const BATCH = 800
export const PER_SITE = 160
export const RECHECK_DAYS = 6
export const STRIKES_TO_CLOSE = 2
const SKIP_SITES = new Set(["linkedin.com", "indeed.com", "indeed.es", "co.indeed.com", "himalayas.app"])
const PAUSE_MS = 1000
/** Presupuesto de tiempo de una corrida: la tarea de GitHub se corta a los 45 minutos y la verificación (hasta 800 enlaces con pausas) se llevaba el margen de las fases siguientes (2 de 8 corridas canceladas el 1-ene-2027). Lo que falta se revisa en la siguiente: se ordena por más viejo/nunca revisado primero. */
export const VERIFY_MINUTES = 12

export type VerifySummary = { checked: number; alive: number; dead: number; unknown: number; closed: number; skippedSites: number }
type Row = { id: string; url: string }

export async function verifyJobs(
  db: Db,
  opts: { probe?: (url: string) => Promise<Verdict>; now?: Date; /** minutos máximos (por defecto VERIFY_MINUTES) */ minutes?: number; log?: (line: string) => void; sleep?: (ms: number) => Promise<void> } = {},
): Promise<VerifySummary> {
  const probe = opts.probe ?? ((u: string) => probeOfferLink(u))
  const log = opts.log ?? (() => {})
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const deadline = Date.now() + (opts.minutes ?? VERIFY_MINUTES) * 60_000
  const out: VerifySummary = { checked: 0, alive: 0, dead: 0, unknown: 0, closed: 0, skippedSites: 0 }

  const raw = (await db.execute(sql`
    select j.id, coalesce(nullif(j.apply->>'url', ''), j.source_url) as url
    from public.jobs j
    where j.status = 'activa'
      and (j.link_checked_at is null or j.link_checked_at < now() - make_interval(days => case when j.source_key like 'portal:%' then ${PORTAL_RECHECK_DAYS}::int else ${RECHECK_DAYS}::int end) or (j.link_strikes > 0 and j.link_checked_at < now() - interval '6 hours'))
      and (
        coalesce(j.posted_at, j.created_at) < now() - make_interval(days => case when j.source_key like 'portal:%' then ${PORTAL_MIN_AGE_DAYS}::int else ${MIN_AGE_DAYS}::int end)
        or j.link_strikes > 0
        or exists (select 1 from public.jobs c where c.status = 'cerrada' and c.dedupe_key = j.dedupe_key and c.id <> j.id)
      )
    order by j.link_strikes desc, j.link_checked_at nulls first, coalesce(j.posted_at, j.created_at) asc
    limit ${BATCH * 3}`)) as unknown as Row[] | { rows: Row[] }
  const rows = Array.isArray(raw) ? raw : raw.rows

  const perSite = new Map<string, number>()
  const lastAt = new Map<string, number>()
  const picked: (Row & { site: string })[] = []
  for (const r of rows) {
    let site = ""
    try {
      site = siteOf(new URL(r.url).hostname)
    } catch {
      continue
    }
    if (SKIP_SITES.has(site)) {
      out.skippedSites++
      continue
    }
    if ((perSite.get(site) ?? 0) >= PER_SITE) continue
    perSite.set(site, (perSite.get(site) ?? 0) + 1)
    picked.push({ ...r, site })
    if (picked.length >= BATCH) break
  }

  const bySite = new Map<string, typeof picked>()
  for (const r of picked) bySite.set(r.site, [...(bySite.get(r.site) ?? []), r])
  // Sitios distintos en paralelo; dentro de un mismo sitio, una petición a la vez con pausa (no se martilla a nadie).
  await Promise.all(
    [...bySite.values()].map(async (list) => {
  for (const r of list) {
    if (Date.now() >= deadline) break
    const wait = (lastAt.get(r.site) ?? 0) + PAUSE_MS - Date.now()
    if (wait > 0) await sleep(wait)
    const v = await probe(r.url).catch((): Verdict => ({ state: "unknown", reason: "Falló la red." }))
    lastAt.set(r.site, Date.now())
    out.checked++
    if (v.state === "alive") {
      out.alive++
      await db.execute(sql`update public.jobs set link_checked_at = now(), link_strikes = 0 where id = ${r.id}`)
    } else if (v.state === "dead") {
      out.dead++
      const res = (await db.execute(sql`
        update public.jobs set link_checked_at = now(), link_strikes = link_strikes + 1,
          status = case when link_strikes + 1 >= ${STRIKES_TO_CLOSE} or ${v.declared === true} then 'cerrada' else status end,
          embedding = case when link_strikes + 1 >= ${STRIKES_TO_CLOSE} or ${v.declared === true} then null else embedding end
        where id = ${r.id} returning status`)) as unknown as { status: string }[] | { rows: { status: string }[] }
      const got = Array.isArray(res) ? res : res.rows
      if (got[0]?.status === "cerrada") {
        out.closed++
        log(`  cerrada: ${r.url} — ${v.reason}`)
      }
    } else {
      out.unknown++
      await db.execute(sql`update public.jobs set link_checked_at = now() where id = ${r.id}`)
    }
  }
    }),
  )
  return out
}
