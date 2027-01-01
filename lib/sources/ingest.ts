import { and, eq, inArray, lt, ne, notInArray, or, isNull, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import { classifyRole, isTechFamily } from "@/lib/jobs/classify"
import type { JobDraft } from "@/lib/jobs/draft"
import { isTalentPool, QUALITY_FUNNEL, QUALITY_FUNNEL_BELOW, safeScore } from "@/lib/jobs/quality"

/** Guardado de ofertas por fuente. */
export type IngestItem = { draft: JobDraft; dedupe: string; externalId: string }
export type IngestResult = { created: number; updated: number; duplicates: number; closed: number; /** ofertas que NO se cerraron porque eran demasiadas de golpe (casi seguro un fallo de lectura, no que desaparecieran) */ closeSkipped?: number; /** publicadas hace más de 45 días: no se guardan, con ejemplos */ tooOld?: number; tooOldSample?: string[]; /** nuevas descartadas por puntaje de calidad bajo, y ejemplos */ lowQuality?: number; lowQualitySample?: string[]; /** repetidas de otra fuente, con ejemplos */ duplicateSample?: string[]; /** la base las rechazó una a una (dato inválido que se escapó): no tumban a las demás */ rejected?: number; rejectedSample?: string }

/** Cierre en masa sospechoso (1-ene-2027: el mínimo bajó de 10 a 4; una fuente de 8 ofertas leída a medias cerraba 7 sin freno): cerrar al menos {MIN} ofertas y más de esta parte de las activas de la fuente en UNA corrida casi siempre es un fallo nuestro o de la fuente (30-dic-2026). */
export const MASS_CLOSE_MIN = 4
export const MASS_CLOSE_SHARE = 0.8

const ex = (col: string) => sql.raw(`excluded."${col}"`)
const CHUNK = 100

/** Qué se actualiza cuando la oferta ya estaba guardada (misma dirección). */
const CONFLICT_SET = {
  sourceName: ex("source_name"),
  title: ex("title"),
  company: ex("company"),
  locationText: ex("location_text"),
  country: ex("country"),
  regions: ex("regions"),
  workMode: ex("work_mode"),
  remoteScope: ex("remote_scope"),
  employmentType: ex("employment_type"),
  seniority: ex("seniority"),
  language: ex("language"),
  // si no cambió se conserva el mismo valor (y su almacenamiento TOAST): reescribirlo en cada corrida llenaba la base de basura (19-dic-2026)
  offer: sql`case when ${jobs.offer} is distinct from excluded."offer" then excluded."offer" else ${jobs.offer} end`,
  skills: ex("skills"),
  apply: ex("apply"),
  salary: ex("salary"),
  postedAt: ex("posted_at"),
  validThrough: ex("valid_through"),
  roleFamily: ex("role_family"),
  isTech: ex("is_tech"),
  sourceKey: ex("source_key"),
  externalId: ex("external_id"),
  dedupeKey: ex("dedupe_key"),
  lastSeenAt: ex("last_seen_at"),
  // el vector solo se recalcula si cambió el contenido
  embedding: sql`case when ${jobs.offer} is distinct from excluded."offer" then null else ${jobs.embedding} end`,
  // lo que Juan ocultó sigue oculto; lo cerrado que reaparece se reactiva
  status: sql`case when ${jobs.status} = 'oculta' then 'oculta' else 'activa' end`,
}
const LOOKUP = 500
/** Ofertas publicadas hace más de este plazo no se guardan (y las que ya están se cierran): ahorra espacio en la base gratuita. */
export const MAX_POSTED_DAYS = 45
/**
 * Empresas con tablero propio (Greenhouse, Lever, Ashby…, y los tableros de Buk): mientras la oferta sigue en su tablero, sigue abierta aunque la hayan publicado hace meses
 * (Juan, 30-dic-2026: Wompi perdía ofertas vivas por esta regla). El tope de 45 días queda para los portales y las fuentes remotas, que sí acumulan avisos viejos.
 */
/**
 * Calidad de una fuente para conservar UNA copia cuando la misma oferta llega por varias: la empresa directo (tablero propio, ATS, Buk) > feeds remotos > portales y agregadores.
 * La copia de mejor fuente reemplaza a la peor en su misma fila (se conservan los guardados y las notas de las personas).
 */
export const sourceRank = (sourceKey: string | null | undefined): number => {
  if (!sourceKey) return 0
  if (sourceKey === "portal:buk" || sourceKey === "portal:empresas") return 3
  if (sourceKey.startsWith("remote:")) return 2
  if (sourceKey.startsWith("portal:")) return 1
  return sourceKey.includes(":") ? 3 : 2
}

export const ignoresAgeCap = (sourceKey: string | null | undefined): boolean => !!sourceKey && (sourceKey === "portal:buk" || (sourceKey.includes(":") && !sourceKey.startsWith("portal:") && !sourceKey.startsWith("remote:")))

/**
 * Guarda las ofertas de UNA fuente en bloques (una sola consulta por 100 ofertas: la base está lejos y una por oferta tardaría minutos).
 * - La clave es la dirección canónica: volver a verla actualiza, no duplica.
 * - La misma oferta que ya llegó de otra fuente o se cargó a mano (mismo título, empresa y país) se descarta.
 * - Lo que Juan ocultó sigue oculto; lo que estaba cerrado y reaparece se reactiva.
 * - Con `closeMissing` (la fuente se leyó completa), lo que ya no aparece se marca como cerrado.
 */
export async function ingest(db: Db, sourceKey: string, items: IngestItem[], opts: { closeMissing: boolean; startedAt: Date; /** direcciones que la fuente SÍ trajo pero no se pudieron guardar (datos inválidos): no se cierran por no haberse actualizado */ keepOpen?: string[] }): Promise<IngestResult> {
  const startedAt = opts.startedAt.toISOString()
  // Solo se consulta lo que esta fuente trae (por bloques): leer TODAS las claves de las demás fuentes en cada corrida movía ~10.000 filas por llamada y agotó el tráfico gratis de Supabase (11-dic-2026).
  const mine = new Set<string>()
  const others = new Map<string, { id: string; sourceKey: string | null; origin: string | null }>()
  const urls = [...new Set(items.map((it) => it.draft.sourceUrl))]
  const keys = [...new Set(items.map((it) => it.dedupe))]
  for (let i = 0; i < urls.length; i += LOOKUP) {
    const rows = await db.select({ u: jobs.sourceUrl }).from(jobs).where(and(eq(jobs.sourceKey, sourceKey), inArray(jobs.sourceUrl, urls.slice(i, i + LOOKUP))))
    for (const r of rows) mine.add(r.u)
  }
  for (let i = 0; i < keys.length; i += LOOKUP) {
    const rows = await db
      .select({ k: jobs.dedupeKey, id: jobs.id, sk: jobs.sourceKey, origin: jobs.origin })
      .from(jobs)
      // `oculta` cuenta: lo que la persona ocultó no puede reaparecer porque otra fuente traiga la misma oferta (1-ene-2027).
      .where(and(inArray(jobs.status, ["activa", "oculta"]), inArray(jobs.dedupeKey, keys.slice(i, i + LOOKUP)), or(isNull(jobs.sourceKey), ne(jobs.sourceKey, sourceKey))))
    for (const r of rows) {
      const prev = others.get(r.k as string)
      if (!prev || sourceRank(r.sk) > sourceRank(prev.sourceKey)) others.set(r.k as string, { id: r.id, sourceKey: r.sk, origin: r.origin })
    }
  }
  const oldest = Date.now() - MAX_POSTED_DAYS * 86_400_000
  const seenUrls = new Set<string>()
  const fresh: IngestItem[] = []
  const upgrades: { id: string; item: IngestItem }[] = []
  let duplicates = 0
  let tooOld = 0
  let lowQuality = 0
  const lowQualitySample: string[] = []
  const tooOldSample: string[] = []
  const duplicateSample: string[] = []
  /** Puntaje de calidad (se guarda con la oferta y alimenta el embudo). Si el cálculo fallara, la oferta se guarda igual, sin puntaje. */
  const qualityOf = (d: JobDraft) =>
    safeScore({ ...d, description: undefined, offer: d.description?.length ? { ...d.offer, description: d.description } : d.offer, sourceKey, origin: "feed", lastSeenAt: startedAt, createdAt: startedAt } as Parameters<typeof safeScore>[0])
  const qualityCols = (d: JobDraft) => {
    const q = qualityOf(d)
    return q ? { quality: q.score, qualityWhy: q.why } : {}
  }

  const label = (d: JobDraft) => `${d.title} · ${d.company ?? "—"}`
  for (const it of items) {
    if (seenUrls.has(it.draft.sourceUrl)) continue
    seenUrls.add(it.draft.sourceUrl)
    if (!ignoresAgeCap(sourceKey) && it.draft.postedAt && new Date(it.draft.postedAt).getTime() < oldest) {
      tooOld++
      if (tooOldSample.length < 12) tooOldSample.push(`${label(it.draft)} · ${it.draft.postedAt!.slice(0, 10)}`)
      continue // demasiado antigua: no se guarda
    }
    const twin = mine.has(it.draft.sourceUrl) ? undefined : others.get(it.dedupe)
    if (twin && twin.origin === "feed" && sourceRank(sourceKey) > sourceRank(twin.sourceKey)) {
      upgrades.push({ id: twin.id, item: it }) // la misma oferta llegó de una fuente mejor: reemplaza a la copia anterior
      continue
    }
    if (twin) {
      duplicates++
      if (duplicateSample.length < 12) duplicateSample.push(label(it.draft))
      continue
    }
    // Embudo de calidad (etapa 3): una oferta NUEVA con casi nada de contenido no entra (se cuenta y queda un ejemplo). Lo que ya está guardado no se toca, los tableros de las propias empresas (confirmados vivos por la empresa) tampoco, y una bolsa de talento
    // entra siempre (lleva su marca). Interruptor: `QUALITY_FUNNEL`.
    if (QUALITY_FUNNEL && !ignoresAgeCap(sourceKey) && !mine.has(it.draft.sourceUrl) && !isTalentPool(it.draft.title)) {
      const q = qualityOf(it.draft)
      if (q && q.score < QUALITY_FUNNEL_BELOW) {
        lowQuality++
        if (lowQualitySample.length < 12) lowQualitySample.push(`${label(it.draft)} · ${q.score} puntos (${q.why.join(", ")})`)
        continue
      }
    }
    fresh.push(it)
  }

  const toRow = ({ draft: d, dedupe, externalId }: IngestItem) =>
  ({

      sourceUrl: d.sourceUrl,
      sourceName: d.sourceName,
      title: d.title,
      company: d.company ?? null,
      locationText: d.locationText ?? null,
      country: d.country ?? null,
      regions: d.regions,
      workMode: d.workMode ?? null,
      remoteScope: d.remoteScope ?? null,
      employmentType: d.employmentType ?? null,
      seniority: d.seniority ?? null,
      language: d.language,
      offer: d.description?.length ? { ...d.offer, description: d.description } : d.offer,
      skills: d.skills,
      apply: d.apply,
      salary: d.salary ?? null,
      postedAt: d.postedAt ?? null,
      validThrough: d.validThrough ?? null,
      roleFamily: (d.roleFamily ?? classifyRole({ title: d.title, skills: d.skills }).family) as string,
      isTech: isTechFamily(d.roleFamily ?? classifyRole({ title: d.title, skills: d.skills }).family),
      sourceKey,
      externalId,
      dedupeKey: dedupe,
      origin: "feed",
      lastSeenAt: startedAt,
      ...qualityCols(d),
  })

  let created = 0
  let updated = 0
  for (const { id, item } of upgrades) {
    // la dirección también cambia: la oferta ahora se abre en la fuente directa; lo oculto sigue oculto
    await db.update(jobs).set({ ...toRow(item), status: sql`case when ${jobs.status} = 'oculta' then 'oculta' else 'activa' end` as unknown as "activa", embedding: null }).where(eq(jobs.id, id))
    updated++
  }
  let rejected = 0
  let rejectedSample: string | undefined
  const upsert = async (rows: ReturnType<typeof toRow>[]) => {
    const res = await db
      .insert(jobs)
      .values(rows)
      .onConflictDoUpdate({
        target: jobs.sourceUrl,
        set: CONFLICT_SET,
      })
      .returning({ inserted: sql<boolean>`(xmax = 0)` })
    for (const r of res) {
      if (r.inserted) created++
      else updated++
    }
  }
  for (let i = 0; i < fresh.length; i += CHUNK) {
    const rows = fresh.slice(i, i + CHUNK).map(toRow)
    try {
      await upsert(rows)
    } catch {
      // Una oferta con un dato que la base no acepta no puede dejar a las otras 99 sin guardar (ni a la fuente en cero en cada corrida): se reintenta una por una y solo se descarta la mala.
      for (const row of rows) {
        try {
          await upsert([row])
        } catch (err) {
          rejected++
          rejectedSample ??= `${row.sourceUrl}: ${(err as Error).message.replace(/\s+/g, " ").slice(0, 160)}`
        }
      }
    }
  }

  // Si la base rechazó TODAS las nuevas, no es un dato raro sino una falla (conexión, esquema): se dice como error de la fuente.
  if (fresh.length > 0 && rejected === fresh.length && created + updated === 0) throw new Error(`La base rechazó todas las ofertas nuevas (${rejectedSample})`)

  let closed = 0
  let closeSkipped: number | undefined
  if (opts.closeMissing && seenUrls.size > 0) {
    const keep = opts.keepOpen?.length ? [notInArray(jobs.sourceUrl, opts.keepOpen)] : []
    const stale = and(eq(jobs.sourceKey, sourceKey), eq(jobs.status, "activa"), or(isNull(jobs.lastSeenAt), lt(jobs.lastSeenAt, startedAt)), ...keep)
    const candidates = (await db.select({ n: sql<number>`count(*)::int` }).from(jobs).where(stale))[0]?.n ?? 0
    const active = (await db.select({ n: sql<number>`count(*)::int` }).from(jobs).where(and(eq(jobs.sourceKey, sourceKey), eq(jobs.status, "activa"))))[0]?.n ?? 0
    if (candidates >= MASS_CLOSE_MIN && candidates > active * MASS_CLOSE_SHARE) closeSkipped = candidates
    else closed = (await db.update(jobs).set({ status: "cerrada", embedding: null }).where(stale).returning({ id: jobs.id })).length
  }
  return { created, updated, duplicates, closed, ...(closeSkipped ? { closeSkipped } : {}), ...(tooOld ? { tooOld, tooOldSample } : {}), ...(lowQuality ? { lowQuality, lowQualitySample } : {}), ...(duplicateSample.length ? { duplicateSample } : {}), ...(rejected ? { rejected, rejectedSample } : {}) }
}
