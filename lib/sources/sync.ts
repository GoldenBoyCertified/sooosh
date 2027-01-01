import { eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import { FAMILIES, isTechFamily } from "@/lib/jobs/classify"
import { normalizeSourceUrl } from "@/lib/jobs/url"
import { queueEnrichment } from "@/lib/enrich/queue"
import { embedMissing } from "@/lib/jobs/embed"
import { fetchBreezy } from "./adapters/breezy"
import { fetchTeamtailor } from "./adapters/teamtailor"
import { fetchAshby } from "./adapters/ashby"
import { fetchBambooHR } from "./adapters/bamboohr"
import { fetchGem } from "./adapters/gem"
import { fetchWorkday } from "./adapters/workday"
import { fetchGetOnBoard } from "./adapters/getonboard"
import { fetchGreenhouse } from "./adapters/greenhouse"
import { fetchLever } from "./adapters/lever"
import { fetchPersonio } from "./adapters/personio"
import { fetchRecruitee } from "./adapters/recruitee"
import { fetchSmartRecruiters } from "./adapters/smartrecruiters"
import { REMOTE_FETCHERS, REMOTE_SOURCES, type RemoteKey } from "./adapters/remote"
import { fetchWorkable } from "./adapters/workable"
import { fetchBuk } from "./portals/buk"
import { fetchCareerPages } from "./career-page"
import { careerSites } from "./candidates"
import { fetchEmpresas } from "./portals/empresas"
import { fetchPortal, PORTALS, type PortalConfig } from "./portals/portal"
import { listCompanies, recordCompanySync, type Ats } from "./companies"
import type { JobDraft } from "@/lib/jobs/draft"
import { ingest, type IngestItem } from "./ingest"
import { externalToDraft, whyDiscarded } from "./normalize"
import { isRateLimited, sleep, type FetchResult, type SyncReport } from "./types"

/**
 * Buk, los sitios de empresas y los portales (cuyo título en la dirección a veces parece de tecnología y no lo es) solo dicen de qué es la oferta al abrirla. Para no volver a pedirle al sitio, en cada corrida, las que no son del sector, se deja una marca mínima
 * ya cerrada (no sale en ninguna búsqueda y se borra sola a los 14 días, así que se vuelve a mirar como mucho cada dos semanas).
 */
const REMEMBER_SKIPPED = new Set(["portal:buk", "portal:empresas", ...PORTALS.map((p) => `portal:${p.key}`)])
async function rememberSkipped(db: Db, sourceKey: string, items: IngestItem[]) {
  if (!items.length) return
  const now = new Date().toISOString()
  await db
    .insert(jobs)
    .values(items.map(({ draft: d, externalId }) => ({ sourceUrl: d.sourceUrl, sourceName: d.sourceName, title: d.title, offer: {}, skills: [], regions: d.regions, roleFamily: d.roleFamily as string, isTech: false, sourceKey, externalId, origin: "feed", status: "cerrada", lastSeenAt: now })))
    .onConflictDoNothing()
}

const normalizeUrl = (u: string) => {
  try {
    return normalizeSourceUrl(u).url
  } catch {
    return u
  }
}

/** Lee una fuente, la normaliza, descarta lo que no es de Latinoamérica o no es del sector (tecnología, diseño, datos, desarrollo, IA) y guarda el resto. Nunca lanza: el error va en el informe. */
async function run(db: Db, source: string, sourceKey: string, fetcher: () => Promise<FetchResult>): Promise<SyncReport> {
  const t0 = Date.now()
  const startedAt = new Date()
  const report: SyncReport = { source, fetched: 0, outOfRegion: 0, duplicates: 0, created: 0, updated: 0, closed: 0, ms: 0 }
  try {
    const { jobs, complete, prefiltered, prefilteredSample, notes } = await fetcher()
    // Un portal que se detuvo por un error del sitio (504, 403…) sin traer nada NO es una lectura exitosa: queda registrado (30-dic-2026: Magneto respondió 504 y la corrida figuraba «✓ 0 nuevas»).
    const stopped = notes?.find((n) => /se detuvo/.test(n))
    if (stopped && jobs.length === 0) report.error = stopped.slice(0, 200)
    const samples: Record<string, string[]> = {}
    const note = (k: string, line: string) => {
      const list = (samples[k] ??= [])
      if (list.length < 12) list.push(line.slice(0, 160))
    }
    if (prefilteredSample?.length) samples.prefiltradas = prefilteredSample
    report.fetched = jobs.length
    if (prefiltered) report.prefiltered = prefiltered
    const items: IngestItem[] = []
    const skipped: IngestItem[] = []
    const keepOpen: string[] = []
    const texts: { draft: JobDraft; text: string }[] = []
    for (const j of jobs) {
      // Una oferta con datos raros se descarta sola y se cuenta; jamás tira la lectura de las demás (el 29-dic-2026 una cifra de años absurda dejó a Magneto365 y Chiletrabajos en 0).
      let n: ReturnType<typeof externalToDraft>
      try {
        n = externalToDraft(j)
      } catch (e) {
        report.invalid = (report.invalid ?? 0) + 1
        keepOpen.push(normalizeUrl(j.url))
        report.invalidSample ??= `${j.url}: ${(e as Error).message.replace(/\s+/g, " ").slice(0, 160)}`
        continue
      }
      if (!n) {
        report.outOfRegion++
        const why = whyDiscarded(j)
        if (why === "portugues") report.portuguese = (report.portuguese ?? 0) + 1
        note(why === "portugues" ? "portugues" : why === "sin-titulo" ? "sinTitulo" : "fueraDeRegion", `${j.title || "(sin título)"} · ${j.company ?? "—"} · ${j.locationText ?? j.countries?.join(", ") ?? "sin lugar"}`)
      }
      else if (!isTechFamily(n.draft.roleFamily)) {
        report.outOfScope = (report.outOfScope ?? 0) + 1
        note("noTech", `${n.draft.title} · ${n.draft.company ?? "—"} → ${FAMILIES[n.draft.roleFamily as keyof typeof FAMILIES] ?? n.draft.roleFamily}`)
        // Los que ninguna regla ubicó se anotan (muestra) para ampliar el diccionario de cargos: lo que no se ve no se puede mejorar.
        if (n.draft.roleFamily === "otros" && (report.unclassified?.length ?? 0) < 15) (report.unclassified ??= []).push(n.draft.title.slice(0, 80))
        skipped.push({ draft: n.draft, dedupe: n.dedupe, externalId: j.externalId })
      } else {
        items.push({ draft: n.draft, dedupe: n.dedupe, externalId: j.externalId })
        texts.push({ draft: n.draft, text: n.text })
      }
    }
    // Una lectura vacía no cierra nada (podría ser un fallo de la fuente, no que no haya ofertas).
    const r = await ingest(db, sourceKey, items, { closeMissing: complete && jobs.length > 0, startedAt, keepOpen })
    Object.assign(report, r)
    if (r.rejected) {
      report.invalid = (report.invalid ?? 0) + r.rejected
      report.invalidSample ??= r.rejectedSample
    }
    if (r.duplicateSample?.length) samples.duplicadas = r.duplicateSample
    if (r.tooOldSample?.length) samples.antiguas = r.tooOldSample
    if (r.lowQualitySample?.length) samples.pocaCalidad = r.lowQualitySample
    if (Object.keys(samples).length) report.samples = samples
    if (REMEMBER_SKIPPED.has(sourceKey)) await rememberSkipped(db, sourceKey, skipped)
    // Las ofertas pobres (sin requisitos ni tareas) se encolan para que la IA las estructure; si la cola falla, la sincronización sigue.
    report.queued = (await queueEnrichment(db, texts).catch(() => ({ queued: 0 }))).queued
  } catch (e) {
    report.error = (e as Error).message
  }
  report.ms = Date.now() - t0
  return report
}

/** Portal sin API (Fase L4): lee solo ofertas nuevas de tecnología, hasta `maxPages` por corrida. */
export async function syncPortal(db: Db, cfg: PortalConfig, maxPages = cfg.maxPages ?? 100, refresh = false): Promise<SyncReport> {
  const known = refresh ? new Set<string>() : new Set((await db.select({ u: jobs.sourceUrl }).from(jobs).where(eq(jobs.sourceKey, `portal:${cfg.key}`))).map((r) => r.u))
  const report = await run(db, cfg.name, `portal:${cfg.key}`, () => fetchPortal(cfg, { known, maxPages, onlyTech: cfg.scope !== "all", techFirst: cfg.scope === "all", doubtful: 40 }))
  return report
}

/** Tableros de empleo de empresas que usan Buk (Nequi, Cotrafa…): lee solo ofertas nuevas, todos los cargos (tecnología primero). Ver `portals/buk.ts` (identidad acordada con Buk). */
export async function syncBuk(db: Db, maxPages = 400, refresh = false): Promise<SyncReport> {
  const known = refresh ? new Set<string>() : new Set((await db.select({ u: jobs.sourceUrl }).from(jobs).where(eq(jobs.sourceKey, "portal:buk"))).map((r) => r.u))
  return run(db, "Buk (tableros de empresas)", "portal:buk", () => fetchBuk({ known, maxPages, onlyTech: false, techFirst: true, rereadKnown: true }))
}

/** Sitios de empleo de empresas colombianas (Terpel, Ecopetrol, ISA, Colsubsidio, Choucair, Sofka…): solo ofertas nuevas, todos los cargos. Ver `portals/empresas.ts`. */
export async function syncEmpresas(db: Db, maxPages = 120, refresh = false): Promise<SyncReport> {
  const known = refresh ? new Set<string>() : new Set((await db.select({ u: jobs.sourceUrl }).from(jobs).where(eq(jobs.sourceKey, "portal:empresas"))).map((r) => r.u))
  return run(db, "Sitios de empresas", "portal:empresas", async () => {
    const own = await fetchEmpresas({ known, maxPages, techFirst: true })
    const pages = await fetchCareerPages(await careerSites(db), { known })
    return { jobs: [...own.jobs, ...pages.jobs], complete: false, notes: [...(own.notes ?? []), ...(pages.notes ?? [])] }
  })
}
export { PORTALS }

/** Fuente remota con API gratuita (Remotive, Jobicy, Himalayas). Pocas lecturas por día: sus términos lo piden. */
export async function syncRemote(db: Db, key: RemoteKey): Promise<SyncReport> {
  const s = REMOTE_SOURCES.find((x) => x.key === key)!
  return run(db, s.name, `remote:${key}`, () => REMOTE_FETCHERS[key]())
}
export { REMOTE_SOURCES }

export const syncGetOnBoard = (db: Db) => run(db, "Get on Board", "getonboard", () => fetchGetOnBoard())

export async function syncCompany(db: Db, c: { id: string; ats: Ats; token: string; name: string | null }): Promise<SyncReport> {
  const company = c.name ?? undefined
  const fetchers: Record<Ats, () => Promise<FetchResult>> = {
    greenhouse: () => fetchGreenhouse(c.token, company),
    lever: () => fetchLever(c.token, company ?? c.token),
    ashby: () => fetchAshby(c.token, company ?? c.token),
    workable: () => fetchWorkable(c.token, company ?? c.token),
    recruitee: () => fetchRecruitee(c.token, company ?? c.token),
    smartrecruiters: () => fetchSmartRecruiters(c.token, company ?? c.token),
    personio: () => fetchPersonio(c.token, company ?? c.token),
    bamboohr: () => fetchBambooHR(c.token, company ?? c.token),
    teamtailor: () => fetchTeamtailor(c.token, c.name ?? undefined),
    breezy: () => fetchBreezy(c.token, c.name ?? undefined),
    gem: () => fetchGem(c.token, c.name ?? undefined),
    workday: async () => fetchWorkday(c.token, company ?? c.token, { known: new Set((await db.select({ u: jobs.sourceUrl }).from(jobs).where(eq(jobs.sourceKey, `workday:${c.token}`))).map((r) => r.u)), round: Math.floor(Date.now() / (6 * 3600 * 1000)) }),
  }
  const r = await run(db, `${c.name ?? c.token} (${c.ats})`, `${c.ats}:${c.token}`, fetchers[c.ats])
  // Una fuente que pidió esperar (429) no es un error de la empresa: se anota como «Limitada» y no cuenta para la alerta de empresas con error.
  // Un tablero que ya no existe («No existe la empresa…») es normal —la empresa cerró o cambió de plataforma—: queda como «Sin tablero» y no cuenta para la alerta de salud (que llevaba rojo 2,5 días por eso).
  const gone = !!r.error && /^No existe /.test(r.error)
  const status = !r.error ? `Leídas ${r.fetched}; guardadas ${r.created + r.updated}` : isRateLimited(r.error) ? `Limitada: ${r.error}` : gone ? `Sin tablero: ${r.error}` : `Error: ${r.error}`
  await recordCompanySync(db, c.id, status, r.created + r.updated).catch(() => {})
  return r
}

/** Minutos para leer empresas en una corrida: con los vectores (otro tanto) la tarea cabe en sus 45 minutos. */
export const COMPANIES_MINUTES = 15

/**
 * Las empresas activas del directorio, una tras otra con una pausa corta (cortesía con cada servicio), empezando por las que llevan más sin leerse.
 * Al agotar el tiempo se detiene: las que faltan quedan de primeras en la siguiente corrida.
 */
/** ¿Esta plataforma entra en la lectura? `only` = solo esas; `exclude` = todas menos esas (Workday tiene su propio turno desde el Mac). */
export const passesCompanyFilter = (ats: Ats, f: { only?: Ats[]; exclude?: Ats[] }) => (!f.only || f.only.includes(ats)) && !f.exclude?.includes(ats)

export async function syncAllCompanies(db: Db, pauseMs = process.env.VITEST ? 0 : 1200, minutes = COMPANIES_MINUTES, filter: { only?: Ats[]; exclude?: Ats[] } = {}): Promise<SyncReport[]> {
  const out: SyncReport[] = []
  const limited: Partial<Record<string, number>> = {} // lecturas seguidas que pidieron esperar (429), por plataforma
  const deadline = Date.now() + minutes * 60_000
  const oldestFirst = (await listCompanies(db)).filter((x) => x.active && passesCompanyFilter(x.ats as Ats, filter)).sort((a, b) => (a.lastSyncedAt ? Date.parse(a.lastSyncedAt) : 0) - (b.lastSyncedAt ? Date.parse(b.lastSyncedAt) : 0))
  for (const c of oldestFirst) {
    if (Date.now() >= deadline) break
    // Workday y Workable limitan por dirección (varias empresas a la vez): tras 3 seguidas limitadas se deja el resto para la próxima lectura, en vez de esperar por cada una.
    if ((limited[c.ats] ?? 0) >= 3) continue
    const r = await syncCompany(db, { id: c.id, ats: c.ats as Ats, token: c.token, name: c.name })
    out.push(r)
    if (c.ats === "workday" || c.ats === "workable") limited[c.ats] = isRateLimited(r.error) ? (limited[c.ats] ?? 0) + 1 : 0
    await sleep(process.env.VITEST ? pauseMs : c.ats === "workday" ? 6_000 : c.ats === "workable" ? 4_000 : pauseMs) // más pausa donde el límite es estricto
  }
  return out
}

/** Calcula los vectores de las ofertas nuevas (un tanto por sincronización, para no tardar minutos; el resto se calcula en las siguientes o con /api/jobs/embed). */
export const embedAfterSync = (db: Db, limit = 120) => embedMissing(db, limit).catch(() => ({ done: 0, pending: 0 }))
