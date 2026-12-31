import { and, desc, eq, isNull, lt, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { jobs, syncRuns } from "@/lib/db/schema"
import { enrichPending } from "@/lib/enrich/worker"
import { refineTrackedTitles } from "@/lib/enrich/title-ai"
import { purgeOld } from "@/lib/events/server"
import { embedMissing } from "@/lib/jobs/embed"
import { dropClosedFromQueue } from "@/lib/enrich/queue"
import { drainByRules } from "@/lib/enrich/rules"
import { expireStale } from "./expire"
import { refreshQuality } from "@/lib/jobs/quality-refresh"
import { learnCompanies } from "./learn"
import { effective, listCatalog, type CatalogRow } from "./catalog"
import { acquireLock, releaseLock } from "./lock"
import { loadRoleRules } from "@/lib/jobs/role-rules"
import { RUN_LOG_DAYS } from "./run-log"
import { purgeMatches, runAlerts, type AlertRunSummary } from "@/lib/alerts/engine"
import { runRadar } from "@/lib/alerts/radar"
import { purgeNotifications } from "@/lib/alerts/notifications"
import { probeOfferLink } from "@/lib/tracking/liveness"
import { verifyJobs, type VerifySummary } from "@/lib/sources/verify"
import { probeDue } from "./candidates"
import { purgeRateLimits } from "@/lib/auth/shared-limit"
import { checkDueOffers, type CheckSummary } from "@/lib/tracking/store"
import { snapshotSourceStats } from "./snapshots"
import { PORTALS, REMOTE_SOURCES, syncAllCompanies, syncBuk, syncEmpresas, syncGetOnBoard, syncPortal, syncRemote } from "./sync"
import type { Funnel, SyncReport } from "./types"

/**
 * Sincronización automática. Corre desde GitHub Actions (cada 3 h, solo la fase «fetch» y los vectores) y desde el Mac (launchd, todo).
 * Cada fuente tiene su propia cadencia —respetuosa con ella— y se omite si se leyó con éxito hace menos de ese tiempo; así el cron puede
 * pasar cada 3 h sin que ninguna fuente se lea de más (Remotive pide ≤ 4 lecturas al día; Jobicy responde 429 si se abusa).
 */
export type Phase = "fetch" | "vectors" | "enrich" | "track" | "verify" | "alerts" | "candidates"
export const ALL_PHASES: Phase[] = ["fetch", "track", "verify", "alerts", "vectors", "enrich"]
/** Un cron nunca cae exacto: una fuente «toca» si pasaron su cadencia menos esta tolerancia. */
export const SLACK_MINUTES = 20
/** Minutos para calcular vectores en la fase propia: lo que falte se calcula en la siguiente corrida (la tarea de GitHub se corta a los 45). */
export const VECTORS_MINUTES = 15
/** Tras 3 fallos seguidos una fuente se considera degradada y solo se reintenta cada 12 h (no se insiste a una fuente caída). */
export const FAILURES_BEFORE_BACKOFF = 3
export const BACKOFF_HOURS = 12

/** `home` = solo desde una conexión residencial (el Mac): Get on Board responde 403 al cliente de Node desde GitHub y no se rodea ese bloqueo. */
export type Runner = "cloud" | "home"
/** Suma los informes de una fuente en su embudo (de lo leído a lo guardado, con el motivo de cada descarte). */
/** Junta los ejemplos de descarte de todas las fuentes de una corrida: máx. 12 por motivo, con la fuente al principio para saber de dónde vienen. */
function mergeSamples(reports: SyncReport[]): Record<string, string[]> | undefined {
  const out: Record<string, string[]> = {}
  for (const r of reports) for (const [k, list] of Object.entries(r.samples ?? {})) {
    const into = (out[k] ??= [])
    for (const line of list) if (into.length < 12) into.push(`${r.source} · ${line}`)
  }
  return Object.keys(out).length ? out : undefined
}

export function funnelOf(reports: SyncReport[]): Funnel {
  const sum = (f: (r: SyncReport) => number | undefined) => reports.reduce((n, r) => n + (f(r) ?? 0), 0)
  return { leidas: sum((r) => r.fetched), prefiltradas: sum((r) => r.prefiltered), invalidas: sum((r) => r.invalid), fueraDeRegion: sum((r) => r.outOfRegion), noTech: sum((r) => r.outOfScope), duplicadas: sum((r) => r.duplicates), nuevas: sum((r) => r.created), actualizadas: sum((r) => r.updated), cerradas: sum((r) => r.closed), ejemploInvalida: reports.find((r) => r.invalidSample)?.invalidSample, sinClasificar: reports.flatMap((r) => r.unclassified ?? []).slice(0, 15), portugues: sum((r) => r.portuguese), antiguas: sum((r) => r.tooOld), pocaCalidad: sum((r) => r.lowQuality), muestras: mergeSamples(reports) }
}

export type Target = { id: string; label: string; everyHours: number; runner?: "home"; run: (db: Db) => Promise<SyncReport[]> }

export const TARGETS: Target[] = [
  { id: "getonboard", label: "Get on Board", everyHours: 3, run: async (db) => [await syncGetOnBoard(db)] },
  // Workday limita (429) las direcciones de GitHub: desde allí casi nunca se leía y sus empresas se perdían (31-dic-2026). Tiene su propio turno, solo desde el Mac (conexión residencial), y las demás empresas no esperan por él.
  { id: "companies", label: "Empresas (Greenhouse, Lever, Ashby, Workable, Recruitee, SmartRecruiters, Personio)", everyHours: 3, run: (db) => syncAllCompanies(db, undefined, undefined, { exclude: ["workday"] }) },
  { id: "workday", label: "Empresas en Workday (desde tu Mac)", everyHours: 6, runner: "home", run: (db) => syncAllCompanies(db, undefined, undefined, { only: ["workday"] }) },
  ...PORTALS.map((p): Target => ({ id: `portal:${p.key}`, label: p.name, everyHours: 6, run: async (db) => [await syncPortal(db, p)] })),
  { id: "portal:buk", label: "Buk (tableros de empresas)", everyHours: 12, run: async (db) => [await syncBuk(db)] },
  { id: "portal:empresas", label: "Sitios de empleo de empresas", everyHours: 12, run: async (db) => [await syncEmpresas(db)] },
  ...REMOTE_SOURCES.map((s): Target => ({ id: `remote:${s.key}`, label: s.name, everyHours: 12, run: async (db) => [await syncRemote(db, s.key)] })),
]

// Cadencias (30-dic-2026): los avisos de los portales viven poco (mediana 6,5–9 días en Magneto, Luk e Infoempleo), por eso se leen cada 6 h y las empresas cada 3 h; las remotas siguen cada 12 h (sus términos).
/** ¿Toca leer esta fuente? Pura (se prueba). `recent` = sus últimas corridas, la más nueva primero. */
export function isDue(everyHours: number, recent: { ok: boolean; at: Date }[], now: Date, force = false): boolean {
  if (force) return true
  const lastOk = recent.find((r) => r.ok)
  const sinceOk = lastOk ? now.getTime() - lastOk.at.getTime() : Infinity
  const failing = recent.length >= FAILURES_BEFORE_BACKOFF && recent.slice(0, FAILURES_BEFORE_BACKOFF).every((r) => !r.ok)
  if (failing && now.getTime() - recent[0].at.getTime() < BACKOFF_HOURS * 3_600_000) return false
  return sinceOk >= everyHours * 3_600_000 - SLACK_MINUTES * 60_000
}

async function recentRuns(db: Db, target: string) {
  const rows = await db.select({ ok: syncRuns.ok, at: syncRuns.finishedAt }).from(syncRuns).where(eq(syncRuns.target, target)).orderBy(desc(syncRuns.finishedAt)).limit(FAILURES_BEFORE_BACKOFF)
  return rows.filter((r) => r.at).map((r) => ({ ok: r.ok, at: new Date(r.at as string) }))
}

/** Horas sin una lectura exitosa de las fuentes que corren en CADA ciclo (Get on Board y empresas). `null` = nunca. Lo usa el vigilante (`pnpm sync --watch`). */
export const INGEST_MAX_SILENCE_HOURS = 8
export async function hoursSinceIngest(db: Db, now = new Date()): Promise<number | null> {
  const row = (await db.select({ at: sql<string | null>`max(${syncRuns.finishedAt})` }).from(syncRuns).where(and(eq(syncRuns.ok, true), sql`${syncRuns.target} in ('getonboard', 'companies')`)))[0]
  return row?.at ? (now.getTime() - new Date(row.at).getTime()) / 3_600_000 : null
}

export type Health = { id: string; label: string; everyHours: number; active: boolean; lastOkAt: string | null; agoHours: number | null; lastError: string | null; failing: boolean; stale: boolean; /** la última lectura trajo mucho menos de lo habitual (p. ej. de 40 a 5): algo cambió en la fuente o en nuestras reglas */ lowYield?: { last: number; usual: number } }

/**
 * ¿La última lectura exitosa rindió mucho menos que lo habitual? `history` = ofertas leídas por las corridas exitosas, la más reciente primero.
 * Se compara con la mediana de las 6 anteriores; solo avisa si lo habitual es ≥ 20 (en fuentes chicas la variación es normal) y la última fue < 30 % de eso.
 */
export function lowYieldOf(history: number[]): { last: number; usual: number } | undefined {
  if (history.length < 4) return undefined
  const [last, ...before] = history
  const sorted = before.slice(0, 6).sort((a, b) => a - b)
  const usual = sorted[Math.floor(sorted.length / 2)]
  return usual >= 20 && last < usual * 0.3 ? { last, usual } : undefined
}
/** Estado de cada fuente para el panel y para que el workflow falle si algo clave lleva demasiado sin sincronizar. */
export async function syncHealth(db: Db, now = new Date(), catalog?: CatalogRow[]): Promise<Health[]> {
  const out: Health[] = []
  const cat = new Map((catalog ?? (await listCatalog(db))).map((r) => [r.key, r]))
  // Una sola consulta con el registro (se guardan solo ~15 días: unos cientos de filas) en vez de dos viajes a la base por fuente (eran ~13 s en total con decenas de fuentes).
  const rows = await db.select({ target: syncRuns.target, ok: syncRuns.ok, at: syncRuns.finishedAt, error: syncRuns.error, fetched: syncRuns.fetched }).from(syncRuns).orderBy(desc(syncRuns.finishedAt))
  const byTarget = new Map<string, { ok: boolean; at: Date; error: string | null; fetched: number }[]>()
  for (const r of rows) if (r.at) byTarget.set(r.target, [...(byTarget.get(r.target) ?? []), { ok: r.ok, at: new Date(r.at as string), error: r.error, fetched: r.fetched }])
  for (const t of TARGETS) {
    const eff = effective(cat.get(t.id), t.everyHours)
    const all = byTarget.get(t.id) ?? []
    const recent = all.slice(0, FAILURES_BEFORE_BACKOFF)
    const lastOk = recent.find((r) => r.ok)
    const lastBad = all.find((r) => !r.ok)
      ? { e: all.find((r) => !r.ok)?.error ?? null }
      : undefined
    out.push({
      id: t.id,
      label: t.label,
      everyHours: eff.everyHours,
      active: eff.active,
      lastOkAt: lastOk?.at.toISOString() ?? null,
      agoHours: lastOk ? Math.max(1, Math.round((now.getTime() - lastOk.at.getTime()) / 3_600_000)) : null,
      lastError: recent[0] && !recent[0].ok ? (lastBad?.e ?? "sin detalle") : null,
      failing: recent.length >= FAILURES_BEFORE_BACKOFF && recent.every((r) => !r.ok),
      // «Atrasada» = sin éxito en 3 ciclos de su cadencia (mínimo 12 h).
      // Una fuente pausada a propósito nunca se marca «atrasada».
      // «Empresas» lee ~400 tableros por turnos (cada uno con su cadencia y sus esperas por 429): lo leído por corrida varía por diseño (57 vs 16.166) y no es una señal de fallo.
      lowYield: eff.active && t.id !== "companies" ? lowYieldOf(all.filter((r) => r.ok).map((r) => r.fetched)) : undefined,
      // Lo que solo se puede leer desde el Mac (`runner: "home"`) no se marca atrasado por una noche con el Mac apagado: a los 7 días sí.
      stale: eff.active && (!lastOk || now.getTime() - lastOk.at.getTime() > (t.runner === "home" ? 7 * 24 : Math.max(12, eff.everyHours * 3)) * 3_600_000),
    })
  }
  return out
}

/** Ofertas activas sin vector (el workflow instala Ollama solo si hay algo que calcular). */
export async function pendingVectors(db: Db): Promise<number> {
  const r = (await db.select({ n: sql<number>`count(*)::int` }).from(jobs).where(and(isNull(jobs.embedding), eq(jobs.status, "activa"))))[0]
  return r?.n ?? 0
}

export type DailyOptions = { runner?: Runner; force?: boolean; only?: string[]; phases?: Phase[]; holder?: string; enrichMinutes?: number; log?: (line: string) => void; now?: () => Date }
export type DailySummary = { locked?: boolean;  targets: { id: string; skipped?: boolean; ok?: boolean; created?: number; updated?: number; closed?: number; error?: string }[]; expired: Awaited<ReturnType<typeof expireStale>>; enriched: number; embedded: number; purgedEvents: number; tracked?: CheckSummary; verified?: VerifySummary; alerts?: AlertRunSummary; ms: number }

export async function runDaily(db: Db, opts: DailyOptions = {}): Promise<DailySummary> {
  const t0 = Date.now()
  const log = opts.log ?? (() => {})
  const now = opts.now ?? (() => new Date())
  const phases = opts.phases?.length ? opts.phases : ALL_PHASES
  const summary: DailySummary = { targets: [], expired: { vencidas: 0, remotas: 0, portales: 0, fuentes: 0, borradas: 0, antiguas: 0 }, enriched: 0, embedded: 0, purgedEvents: 0, ms: 0 }

  // Una sola corrida de lectura a la vez (GitHub Actions y el Mac comparten la base): si otra está en curso, esta se retira sin error.
  // La IA que estructura ofertas tiene su PROPIO candado: una tanda larga en el Mac no frena la lectura de fuentes en la nube.
  const holder = opts.holder ?? `run-${process.pid}-${Date.now()}`
  const needsMain = phases.includes("fetch") || phases.includes("vectors")
  if (needsMain && !(await acquireLock(db, holder))) {
    log("Otra sincronización está en curso: esta corrida se retira.")
    return { ...summary, locked: true, ms: Date.now() - t0 }
  }
  try {
    // Reglas de cargos editables (panel de administración): se cargan una vez por corrida y las usa `classifyRole`.
    if (phases.includes("fetch")) log(`Reglas de cargos editables: ${await loadRoleRules(db)}`)
    if (phases.includes("fetch")) {
      // Antes de leer, se suman las empresas nuevas vistas en enlaces de postulación: así se leen en esta misma corrida. Si falla, la sincronización sigue.
      const learned = await learnCompanies(db).catch(() => [] as string[])
      if (learned.length) log(`+ Empresas aprendidas de enlaces: ${learned.join(", ")}`)
      const catalog = new Map((await listCatalog(db)).map((r) => [r.key, r]))
      for (const t of TARGETS.filter((x) => (!opts.only?.length || opts.only.includes(x.id)) && !(opts.runner === "cloud" && x.runner === "home"))) {
        const eff = effective(catalog.get(t.id), t.everyHours)
        if (!eff.active) {
          log(`· ${t.label}: pausada en el catálogo de fuentes, se omite`)
          summary.targets.push({ id: t.id, skipped: true })
          continue
        }
        if (!isDue(eff.everyHours, await recentRuns(db, t.id), now(), opts.force)) {
          log(`· ${t.label}: no toca todavía (cada ${eff.everyHours} h) o está en pausa por fallos`)
          summary.targets.push({ id: t.id, skipped: true })
          continue
        }
        const startedAt = now()
        let reports: SyncReport[] = []
        try {
          reports = await t.run(db)
        } catch (e) {
          reports = [{ source: t.label, fetched: 0, outOfRegion: 0, duplicates: 0, created: 0, updated: 0, closed: 0, ms: 0, error: (e as Error).message }]
        }
        const sum = (k: "created" | "updated" | "closed" | "fetched") => reports.reduce((n, r) => n + (r[k] ?? 0), 0)
        const errors = reports.filter((r) => r.error).map((r) => `${r.source}: ${r.error}`.slice(0, 160))
        // Ofertas descartadas por datos inválidos: no hacen fallar la fuente, pero se dejan a la vista para diagnosticar.
        for (const r of reports) if (r.invalid) log(`⚠ ${r.source}: ${r.invalid} ofertas descartadas por datos inválidos (ej.: ${r.invalidSample ?? "—"})`)
        // «Con éxito» = al menos una lectura sin error (una empresa caída no invalida a las demás).
        const ok = reports.length > 0 && errors.length < reports.length
        const funnel = funnelOf(reports)
        await db.insert(syncRuns).values({ target: t.id, startedAt: startedAt.toISOString(), finishedAt: now().toISOString(), ok, fetched: sum("fetched"), created: sum("created"), updated: sum("updated"), closed: sum("closed"), error: errors.join(" | ").slice(0, 500) || null, funnel })
        log(`${ok ? "✓" : "✗"} ${t.label}: ${sum("created")} nuevas, ${sum("updated")} actualizadas, ${sum("closed")} cerradas${errors.length ? ` · ${errors.length} con error` : ""}`)
        if (funnel.leidas + funnel.prefiltradas > 0) log(`  embudo: ${funnel.prefiltradas} descartadas por el título sin abrir · ${funnel.leidas} leídas → ${funnel.invalidas} inválidas, ${funnel.fueraDeRegion} fuera de región o en portugués, ${funnel.noTech} no son de tecnología, ${funnel.duplicadas} duplicadas → ${funnel.nuevas} nuevas`)
        summary.targets.push({ id: t.id, ok, created: sum("created"), updated: sum("updated"), closed: sum("closed"), error: errors[0] })
      }
      summary.expired = await expireStale(db).catch(() => summary.expired)
      // El puntaje de calidad envejece con la frescura: se recalcula (solo se escribe lo que cambió).
      await refreshQuality(db).then((r) => log(`Calidad: ${r.checked} puntajes revisados, ${r.changed} actualizados`)).catch(() => {})
      // Lo que se cerró mientras esperaba en la cola de IA ya no se estructura.
      await dropClosedFromQueue(db).then((n) => n > 0 && log(`Cola de IA: ${n} ofertas cerradas sacadas de la cola`)).catch(() => {})
      // Las que se pueden estructurar por reglas (títulos y viñetas) se resuelven aquí, sin modelo: así la IA del Mac atiende solo lo difícil.
      await drainByRules(db).then((r) => r.resolved > 0 && log(`Cola de IA: ${r.resolved} de ${r.checked} resueltas por reglas, sin modelo`)).catch(() => {})
      log(`Vencimiento: ${summary.expired.vencidas} por vigencia, ${summary.expired.remotas} remotas sin verse, ${summary.expired.portales} de portales muy antiguas, ${summary.expired.fuentes} de fuentes sin leerse en ${10} días, ${summary.expired.borradas} cerradas borradas por más de 14 días`)
      summary.purgedEvents = await purgeOld(db, true).catch(() => 0)
      await purgeRateLimits(db).catch(() => {})
      // Foto diaria por fuente (idempotente: la última lectura del día queda como la foto); se conserva 400 días.
      const snap = await snapshotSourceStats(db).catch(() => 0)
      log(`Foto diaria: ${snap} fuentes`)
      await db.execute(sql`delete from public.source_daily_stats where day < (now() at time zone 'utc')::date - 400`).catch(() => {})
      // El historial de lecturas (fichas de fuentes y «Registros») dura 15 días: lo anterior se borra (Juan, 21-dic-2026).
      await db.delete(syncRuns).where(lt(syncRuns.finishedAt, sql`now() - make_interval(days => ${RUN_LOG_DAYS})`)).catch(() => {})
    }

    if (phases.includes("vectors")) {
      const deadline = Date.now() + VECTORS_MINUTES * 60_000
      for (let i = 0; i < 60 && Date.now() < deadline; i++) {
        const r = await embedMissing(db, 40).catch(() => ({ done: 0, pending: 0 }))
        summary.embedded += r.done
        if (r.done === 0) break
      }
      log(`Vectores: ${summary.embedded} nuevos`)
    }
  } finally {
    if (needsMain) await releaseLock(db, holder).catch(() => {})
  }

  // Ofertas guardadas por las personas: ¿siguen abiertas? Solo lee los enlaces públicos; no necesita IA ni el candado principal.
  if (phases.includes("track")) {
    summary.tracked = await checkDueOffers(db, { probe: (u) => probeOfferLink(u), now: now(), log }).catch((e) => {
      log(`Ofertas guardadas: error (${(e as Error).message})`)
      return undefined
    })
    if (summary.tracked) log(`Ofertas guardadas: ${summary.tracked.urls} enlaces revisados (${summary.tracked.alive} abiertas, ${summary.tracked.dead} con señal de cierre, ${summary.tracked.unknown} sin poder verificar); ${summary.tracked.newlyClosed} pasaron a finalizada`)
  }

  // Verificación de ofertas sospechosas (viejas o con copias cerradas): abre su enlace público y cierra las que ya no existen (dos revisiones seguidas). Sin IA.
  if (phases.includes("verify")) {
    summary.verified = await verifyJobs(db, { now: now(), log }).catch((e) => {
      log(`Verificación: error (${(e as Error).message})`)
      return undefined
    })
    if (summary.verified) log(`Verificación: ${summary.verified.checked} enlaces revisados (${summary.verified.alive} abiertos, ${summary.verified.dead} con señal de cierre, ${summary.verified.unknown} sin poder verificar); ${summary.verified.closed} cerradas`)
  }

  // Alertas de las personas: ofertas nuevas del buscador que cumplen sus condiciones → avisos dentro de la app. Va DESPUÉS de leer las fuentes.
  // Empresas candidatas: busca su dominio y su tablero de empleo y promueve las que tienen ofertas del sector. No necesita el candado principal (solo toca `company_candidates` y el directorio).
  if (phases.includes("candidates")) {
    const r = await probeDue(db, { minutes: opts.enrichMinutes ?? 12, log }).catch((e) => {
      log(`Candidatas: error (${(e as Error).message})`)
      return undefined
    })
    if (r) log(`Candidatas: ${r.checked} revisadas, ${r.promoted} pasaron al directorio, ${r.pages} con página de empleo, ${r.none} sin tablero`)
  }

  if (phases.includes("alerts")) {
    summary.alerts = await runAlerts(db, now(), log).catch((e) => {
      log(`Alertas: error (${(e as Error).message})`)
      return undefined
    })
    if (summary.alerts) log(`Alertas: ${summary.alerts.alerts} revisadas, ${summary.alerts.newMatches} ofertas nuevas encontradas, ${summary.alerts.notifications} avisos, ${summary.alerts.paused} pausadas por inactividad`)
    const radar = await runRadar(db, now(), log).catch((e) => {
      log(`Radar de empresas: error (${(e as Error).message})`)
      return undefined
    })
    if (radar) log(`Radar de empresas: ${radar.follows} seguimientos revisados, ${radar.notifications} avisos`)
    await purgeMatches(db).catch(() => 0)
    await purgeNotifications(db).catch(() => 0)
  }

  if (phases.includes("enrich")) {
    const enrichHolder = `${holder}:enrich`
    const enrichTtl = (opts.enrichMinutes ?? 20) + 30
    if (!(await acquireLock(db, enrichHolder, enrichTtl, "sync-enrich"))) {
      log("Ya hay otra tanda de IA en curso: se omite.")
    } else {
      try {
        // IA local con presupuesto de tiempo: rondas de 5 hasta agotarlo, hasta que no queden pendientes o Ollama no responda.
        const deadline = Date.now() + (opts.enrichMinutes ?? 20) * 60_000
        while (Date.now() < deadline) {
          const r = await enrichPending(db, 5).catch(() => null)
          if (!r || r.processed === 0) {
            if (r?.stoppedBy) log(`IA local: se detuvo (${r.stoppedBy})`)
            break
          }
          summary.enriched += r.processed
          if (r.stoppedBy) {
            log(`IA local: se detuvo (${r.stoppedBy})`)
            break
          }
        }
        log(`IA local: ${summary.enriched} ofertas estructuradas`)
        const titles = await refineTrackedTitles(db).catch(() => null)
        if (titles?.checked) log(`IA local: ${titles.changed} de ${titles.checked} títulos de publicaciones corregidos`)
        // Lo que cambió al estructurar necesita vector nuevo.
        for (let i = 0; i < 10; i++) {
          const r = await embedMissing(db, 120).catch(() => ({ done: 0, pending: 0 }))
          summary.embedded += r.done
          if (r.done === 0) break
        }
      } finally {
        await releaseLock(db, enrichHolder, "sync-enrich").catch(() => {})
      }
    }
  }
  summary.ms = Date.now() - t0
  return summary
}
