import { assessGhost, type GhostAssessment } from "@/lib/jobs/ghost"
import { descriptionOf } from "@/lib/offer/description"
import { and, eq, gt, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { jobs } from "@/lib/db/schema"
import type { Offer } from "@/lib/schemas/offer"
import type { Apply } from "./apply"
import { WORK_MODES, type WorkMode } from "./draft"
import type { Salary } from "./salary"
import { LATAM_CODES } from "./geo"
import { employmentValues, LEVEL_FILTERS, SKILL_FILTERS } from "./filters"
import { fold } from "@/lib/keywords/normalize"
import { ALL_REGIONS } from "./region"
import { buildTextQuery } from "./text-query"
import { QUALITY_ORDER, QUALITY_POOR_BELOW } from "./quality"

/** Una tarjeta tal como la ve quien busca (sin el vector ni datos de administración). */
export type JobCard = {
  id: string
  title: string
  company: string | null
  locationText: string | null
  country: string | null
  regions: string[]
  workMode: WorkMode | null
  remoteScope: string | null
  employmentType: string | null
  seniority: string | null
  language: string | null
  skills: string[]
  apply: Apply | null
  salary: Salary | null
  sourceName: string
  sourceUrl: string
  postedAt: string | null
  createdAt: string
  /** `manual` = la revisó y cargó una persona de Sooosh desde el panel; `feed` = la trajo una fuente automática */
  origin: string
  isNew: boolean
  /** posible oferta fantasma (`lib/jobs/ghost.ts`); `none` si no hay señales */
  ghost?: GhostAssessment
  roleFamily: string | null
  isTech: boolean
  offer: Offer
  /** puntaje de calidad 0–100 y las señales que más pesaron (`lib/jobs/quality.ts`); null si aún no se calcula */
  quality?: number | null
  qualityWhy?: string[] | null
  /** la descripción de la oferta (viene dentro de `offer.description` en la base) */
  description?: string[]
}

/** `tecnologia` = solo cargos de tecnología (desarrollo, datos, diseño digital, producto, infraestructura…); `todas` = sin filtro. */
export type Area = "tecnologia" | "todas"
export type SearchParams = { region: string; /** sin texto: las ofertas de estas familias de cargo van primero (los cargos de interés de la persona), y dentro de cada grupo, por fecha */ preferFamilies?: string[];  /** solo las que entraron a Sooosh después de esta fecha («nuevas desde tu última visita») */ createdAfter?: Date; /** con `createdAfter`: tope superior (exclusivo) del tramo */ createdBefore?: Date; /** tipos de contrato (identificadores de `EMPLOYMENT_FILTERS`) */ types?: string[]; /** niveles (`LEVEL_FILTERS`) */ levels?: string[]; /** cualquiera de estas habilidades */ skills?: string[]; /** solo las que publican salario */ withSalary?: boolean; /** solo las de las últimas 48 horas */ fresh?: boolean; /** sin texto: desde qué posición seguir (paginación real) */ offset?: number; q?: string; /** solo las seleccionadas por Sooosh (cargadas y revisadas desde el panel) */ curated?: boolean; mode?: WorkMode; area?: Area; limit?: number; embedding?: number[]; /** vector del CV: sin texto de búsqueda, trae primero las ofertas más cercanas a la persona */ profileEmbedding?: number[] }
/** `total` = cuántas ofertas activas cumplen los filtros y el texto (no solo las de la página): es el número del distintivo «Ofertas encontradas». */
export type SearchResult = { jobs: JobCard[]; semantic: boolean; total: number; /** con `offset`: cuántas filas de la base se han recorrido en total (para el «quedan N») */ consumed?: number }

/** Distancia coseno máxima para que un resultado semántico cuente como relacionado (bge-m3). Calibrado con 5 ofertas y 12 consultas (docs/BENCHMARKS.md): lo relevante queda en 0,39–0,52 y lo que no tiene relación en ≥ 0,57. Reajustar con ofertas reales. */
export const MAX_SEMANTIC_DISTANCE = 0.54
/** Antigüedad máxima (días desde que se publicó, o entró a Sooosh si la fuente no da fecha) de lo que muestra el buscador. */
export const MAX_AGE_DAYS = 90
const RRF_K = 60

export const jobCols = {
  id: jobs.id,
  title: jobs.title,
  company: jobs.company,
  locationText: jobs.locationText,
  country: jobs.country,
  regions: jobs.regions,
  workMode: jobs.workMode,
  remoteScope: jobs.remoteScope,
  employmentType: jobs.employmentType,
  seniority: jobs.seniority,
  language: jobs.language,
  skills: jobs.skills,
  apply: jobs.apply,
  salary: jobs.salary,
  sourceName: jobs.sourceName,
  sourceUrl: jobs.sourceUrl,
  postedAt: jobs.postedAt,
  createdAt: jobs.createdAt,
  origin: jobs.origin,
  /** entró a Sooosh hace menos de 48 h (se calcula en la base: así no depende del reloj del navegador) */
  // «Nueva» = publicada en las últimas 48 h (la fecha de la fuente; si no la trae, la de carga en Sooosh).
  isNew: sql<boolean>`coalesce(${jobs.postedAt}, ${jobs.createdAt}) > now() - interval '48 hours'`,
  roleFamily: jobs.roleFamily,
  isTech: jobs.isTech,
  offer: jobs.offer,
  quality: jobs.quality,
  qualityWhy: jobs.qualityWhy,
  /** días desde que se publicó (o entró a Sooosh): insumo del detector de ofertas fantasma */
  ageDays: sql<number | null>`extract(day from now() - coalesce(${jobs.postedAt}, ${jobs.createdAt}))::int`,
  /** copias CERRADAS del mismo cargo, empresa y país (misma `dedupe_key`): señal de que la empresa lo republica */
  closedCopies: sql<number>`(select count(*)::int from jobs as copies where copies.dedupe_key = "jobs"."dedupe_key" and copies.status = 'cerrada' and copies.id <> "jobs"."id")`  // calificado a mano: drizzle quita el prefijo de tabla en consultas de una sola tabla,
}

/**
 * Filtro de región. «LATAM» = ofertas marcadas LATAM. Un país = ofertas de ese país + las REMOTAS abiertas a toda Latinoamérica
 * (sin país propio): una oferta presencial de México no debe salirle a quien busca en Colombia.
 */
export function regionFilter(region: string): SQL | undefined {
  if (!region || region === ALL_REGIONS) return undefined
  // Una tarjeta marcada «TODAS» (cargada a mano, sin región conocida) aparece en cualquier región.
  const open = sql`${jobs.regions} @> ARRAY[${ALL_REGIONS}]::text[]`
  if (region === "LATAM") return sql`(${jobs.regions} @> ARRAY['LATAM']::text[] OR ${open})`
  // Las ofertas remotas «para toda Latinoamérica» solo valen para quien busca desde un país latinoamericano (no desde EE. UU. ni España).
  if (!LATAM_CODES.has(region)) return sql`(${jobs.regions} @> ARRAY[${region}]::text[] OR ${open})`
  return sql`(${jobs.regions} @> ARRAY[${region}]::text[] OR ${open} OR (${jobs.workMode} = 'remoto' AND ${jobs.country} IS NULL AND ${jobs.regions} @> ARRAY['LATAM']::text[]))`
}

const base = (p: SearchParams) =>
  and(
    eq(jobs.status, "activa"),
    or(isNull(jobs.validThrough), gt(jobs.validThrough, sql`now()`)),
    // Nada de más de 90 días en el buscador (Juan, 31-dic-2026; `MAX_AGE_DAYS`), salvo lo que la persona agregó a mano. Es un filtro de la consulta: la fila no se toca.
    or(eq(jobs.origin, "manual"), sql`coalesce(${jobs.postedAt}, ${jobs.createdAt}) > now() - make_interval(days => ${MAX_AGE_DAYS})`),
    regionFilter(p.region),
    p.mode && (WORK_MODES as readonly string[]).includes(p.mode) ? eq(jobs.workMode, p.mode) : undefined,
    p.area === "tecnologia" ? eq(jobs.isTech, true) : undefined,
    p.curated ? eq(jobs.origin, "manual") : undefined,
    p.types?.length ? inArray(jobs.employmentType, employmentValues(p.types)) : undefined,
    p.levels?.length ? inArray(jobs.seniority, LEVEL_FILTERS.filter((l) => p.levels?.includes(l.id)).map((l) => l.id)) : undefined,
    p.skills?.length ? sql`${jobs.skills} && ARRAY[${sql.join(SKILL_FILTERS.filter((s) => p.skills?.includes(s)).map((s) => sql`${s}`), sql`, `)}]::text[]` : undefined,
    p.withSalary ? isNotNull(jobs.salary) : undefined,
    p.fresh ? sql`coalesce(${jobs.postedAt}, ${jobs.createdAt}) > now() - interval '48 hours'` : undefined,
    p.createdAfter ? sql`${jobs.createdAt} > ${p.createdAfter.toISOString()}` : undefined,
    p.createdBefore ? sql`${jobs.createdAt} < ${p.createdBefore.toISOString()}` : undefined,
  )

/** Orden por calidad: las de «Poca información» (puntaje bajo) al final de su tramo; las sin puntaje cuentan como normales y las cargadas por Sooosh (`manual`, ya revisadas por una persona) nunca bajan. Vacío si el interruptor está apagado. */
const weakLast = (): SQL[] => (QUALITY_ORDER ? [sql`case when ${jobs.origin} <> 'manual' and coalesce(${jobs.quality}, 100) < ${QUALITY_POOR_BELOW} then 1 else 0 end`] : [])

const countWhere = async (db: Db, where: SQL | undefined): Promise<number> => (await db.select({ n: sql<number>`count(*)::int` }).from(jobs).where(where))[0]?.n ?? 0

/** Columna generada `jobs.search` (tsvector): vive solo en la base, no en el esquema tipado. */
const SEARCH = sql.raw("jobs.search")

const unaccent = (v: SQL | string) => sql`public.f_unaccent(${v})`

type Row = Omit<JobCard, "workMode" | "offer" | "apply" | "salary" | "description" | "ghost"> & { workMode: string | null; offer: unknown; apply: unknown; salary: unknown; ageDays?: number | null; closedCopies?: number }
export const toCard = ({ ageDays, closedCopies, ...r }: Row): JobCard => ({ ...r, ghost: assessGhost({ ageDays: ageDays ?? null, closedCopies: closedCopies ?? 0, company: r.company ?? null }), description: descriptionOf(r.offer), workMode: r.workMode as WorkMode | null, offer: r.offer as Offer, apply: (r.apply as Apply | null) ?? null, salary: (r.salary as Salary | null) ?? null })

/**
 * Una sola tarjeta por vacante repetida: mismo cargo, empresa, país, regiones y CIUDAD (p. ej. 11 «Vendedores Terreno» de la misma empresa en la misma ciudad, o 9 «Picker» de
 * Rappi en Lima). El mismo cargo en otra ciudad NO se colapsa (Madrid y Barcelona siguen separadas). Se conserva la primera, que es la mejor posicionada. Medido el 29-nov-2026:
 * 221 de 7.054 ofertas activas eran repeticiones de este tipo. Solo afecta a la lista de resultados: cada oferta sigue existiendo y se abre por su enlace.
 */
export function collapseSimilar<T extends Pick<JobCard, "title" | "company" | "country" | "regions" | "locationText">>(cards: T[]): T[] {
  const seen = new Set<string>()
  return cards.filter((c) => {
    const key = [c.title, c.company ?? "", c.country ?? "", [...c.regions].sort().join(","), c.locationText ?? ""].map((x) => fold(x).replace(/[^a-z0-9]+/g, " ").trim()).join("|")
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Mezcla dos listas ordenadas (texto y significado) con Reciprocal Rank Fusion: lo que aparece alto en ambas, gana. */
export function fuse<T extends { id: string }>(lists: T[][]): T[] {
  const score = new Map<string, number>()
  const item = new Map<string, T>()
  for (const list of lists) {
    list.forEach((it, i) => {
      score.set(it.id, (score.get(it.id) ?? 0) + 1 / (RRF_K + i + 1))
      if (!item.has(it.id)) item.set(it.id, it)
    })
  }
  return [...item.values()].sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0))
}

export async function searchJobs(db: Db, p: SearchParams): Promise<SearchResult> {
  const limit = Math.min(Math.max(p.limit ?? 30, 1), 200)
  const q = p.q?.trim().slice(0, 120)
  if (!q) {
    const byProfile = p.profileEmbedding?.length ? sql`${jobs.embedding}::extensions.halfvec <=> ${sql`${JSON.stringify(p.profileEmbedding)}::extensions.halfvec`} asc nulls last` : null
    // Paginación real: con `offset` se piden exactamente las filas de esa página (orden estable por fecha y id).
    if (p.offset !== undefined && !byProfile) {
      const [page, total] = await Promise.all([
        db.select(jobCols).from(jobs).where(base(p)).orderBy(...weakLast(), p.createdAfter || p.createdBefore ? sql`${jobs.createdAt} desc` : sql`coalesce(${jobs.postedAt}, ${jobs.createdAt}) desc`, jobs.id).limit(limit).offset(p.offset),
        countWhere(db, base(p)),
      ])
      return { jobs: collapseSimilar(page.map(toCard)), semantic: false, total, consumed: p.offset + page.length }
    }
    const [rows, total] = await Promise.all([
      db.select(jobCols).from(jobs).where(base(p)).orderBy(...(p.preferFamilies?.length ? [sql`case when ${inArray(jobs.roleFamily, p.preferFamilies)} then 0 else 1 end`] : []), ...(byProfile ? [] : weakLast()), byProfile ?? sql`coalesce(${jobs.postedAt}, ${jobs.createdAt}) desc`).limit(Math.min(limit * 2, 400)),
      countWhere(db, base(p)),
    ])
    return { jobs: collapseSimilar(rows.map(toCard)).slice(0, limit), semantic: false, total }
  }
  // Texto: cada palabra con sus equivalentes (español/inglés), por prefijo y también en las habilidades (`lib/jobs/text-query.ts`). «remoto» etc. pasan a ser el filtro de modalidad.
  const tq = buildTextQuery(q)
  const sp: SearchParams = tq.mode && !p.mode ? { ...p, mode: tq.mode } : p
  if (!tq.strict) return searchJobs(db, { ...sp, q: undefined })
  const both = (s: string) => sql`(to_tsquery('simple', ${s}) || to_tsquery('spanish', ${s}))`
  const strictQ = both(tq.strict)
  const like = `%${q.replace(/[\\%_]/g, "\\$&")}%`
  const strictWhere = or(sql`${SEARCH} @@ ${strictQ}`, sql`${unaccent(sql`${jobs.title} || ' ' || coalesce(${jobs.company}, '')`)} ilike ${unaccent(like)}`)
  const rank = (qq: SQL) => sql`ts_rank_cd(${SEARCH}, ${qq}) desc`
  const recency = sql`coalesce(${jobs.postedAt}, ${jobs.createdAt}) desc`
  const [strict, strictTotal] = await Promise.all([
    db.select(jobCols).from(jobs).where(and(base(sp), strictWhere)).orderBy(rank(strictQ), recency).limit(limit),
    countWhere(db, and(base(sp), strictWhere)),
  ])
  let lexical = strict
  let lexicalTotal = strictTotal
  // Con pocas coincidencias exactas se completa con «alguna de las palabras» (las que cumplen más palabras van primero).
  if (strict.length < Math.max(12, Math.floor(limit / 2)) && tq.relaxed) {
    const relaxedQ = both(tq.relaxed)
    const seen = new Set(strict.map((r) => r.id))
    const extra = await db.select(jobCols).from(jobs).where(and(base(sp), sql`${SEARCH} @@ ${relaxedQ}`)).orderBy(rank(relaxedQ), recency).limit(limit)
    lexical = [...strict, ...extra.filter((r) => !seen.has(r.id))].slice(0, limit)
    lexicalTotal = Math.max(strictTotal, lexical.length, await countWhere(db, and(base(sp), sql`${SEARCH} @@ ${relaxedQ}`)))
  }
  // Errores de tipeo («dsieñador», «desarollador»): si casi no hay nada, se busca por parecido de letras en título y habilidades.
  if (lexical.length < 5) {
    const needle = sql`public.f_unaccent(lower(${tq.tokens.join(" ")}))`
    const hay = sql`public.f_unaccent(lower(${jobs.title} || ' ' || public.f_arr_text(${jobs.skills})))`
    const seen = new Set(lexical.map((r) => r.id))
    const typo = await db.select(jobCols).from(jobs).where(and(base(sp), sql`extensions.word_similarity(${needle}, ${hay}) > 0.45`)).orderBy(sql`extensions.word_similarity(${needle}, ${hay}) desc`, recency).limit(limit)
    lexical = [...lexical, ...typo.filter((r) => !seen.has(r.id))].slice(0, limit)
    lexicalTotal = Math.max(lexicalTotal, lexical.length)
  }
  let semantic: typeof lexical = []
  if (p.embedding?.length) {
    const vec = sql`${JSON.stringify(p.embedding)}::extensions.halfvec`
    semantic = await db
      .select(jobCols)
      .from(jobs)
      .where(and(base(sp), sql`${jobs.embedding} IS NOT NULL`, sql`(${jobs.embedding}::extensions.halfvec <=> ${vec}) < ${MAX_SEMANTIC_DISTANCE}`))
      .orderBy(sql`${jobs.embedding}::extensions.halfvec <=> ${vec}`)
      .limit(limit)
  }
  const merged = collapseSimilar(fuse([lexical, semantic])).slice(0, limit)
  // El conteo es el del texto; si el significado trajo más de lo que el texto encontró, no se muestra un total menor que lo que se ve.
  return { jobs: merged.map(toCard), semantic: !!p.embedding?.length, total: Math.max(lexicalTotal, merged.length) }
}

/** Cuántas ofertas que cumplen los filtros entraron a Sooosh después de `since` (el número de «N nuevas desde tu última visita»: cuenta en la base, no solo las que ya se cargaron). */
export const countNewJobs = (db: Db, p: SearchParams, since: Date): Promise<number> => countWhere(db, base({ ...p, createdAfter: since }))

/** Total de ofertas activas y vigentes de toda la plataforma (sin región, área ni modalidad): el número del distintivo antes de que alguien busque o filtre. */
export const countPlatformJobs = (db: Db): Promise<number> => countWhere(db, base({ region: ALL_REGIONS, area: "todas" }))

/** Varias ofertas activas por id (las guardadas de una persona), en el orden pedido. */
export async function getJobCards(db: Db, ids: string[]): Promise<JobCard[]> {
  if (ids.length === 0) return []
  const rows = await db.select(jobCols).from(jobs).where(and(inArray(jobs.id, ids), eq(jobs.status, "activa")))
  const byId = new Map(rows.map((r) => [r.id, toCard(r)]))
  return ids.map((i) => byId.get(i)).filter((j): j is JobCard => !!j)
}

/** Una oferta activa por id (para su página de detalle). null si no existe o no está activa. */
export async function getJobCard(db: Db, id: string): Promise<JobCard | null> {
  const row = (await db.select(jobCols).from(jobs).where(and(eq(jobs.id, id), eq(jobs.status, "activa"))).limit(1))[0]
  return row ? toCard(row) : null
}
