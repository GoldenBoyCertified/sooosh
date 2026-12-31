import { NextResponse } from "next/server"
import { z } from "zod"
import { WORK_MODES } from "@/lib/jobs/draft"
import { EMPLOYMENT_IDS, LEVEL_IDS, SKILL_FILTERS } from "@/lib/jobs/filters"
import { embedProfile, embedQuery } from "@/lib/jobs/embed"
import { affinityFor } from "@/lib/events/server"
import { personalize } from "@/lib/events/personalize"
import { MATCH_MIN } from "@/lib/jobs/match"
import { rankByFit } from "@/lib/jobs/rank"
import { isRegion } from "@/lib/jobs/region"
import { withDb } from "@/lib/db/resilient"
import { countNewJobs, getJobCards, searchJobs } from "@/lib/jobs/search"
import { cvSchema } from "@/lib/schemas/cv"
import { createMemo } from "@/lib/util/memo"
import { getCurrentUser, getProfile } from "@/lib/auth/session"
import { familiesOfInterests } from "@/lib/jobs/interests"

const bodySchema = z.object({
  region: z.string().refine(isRegion, "Región desconocida"),
  q: z.string().trim().max(120).optional(),
  /** búsqueda «mientras escribe»: solo texto (milisegundos); el significado (vector en Ollama) se suma cuando la persona hace una pausa */
  fast: z.boolean().default(false),
  mode: z.enum(WORK_MODES).optional(),
  /** `tecnologia` = solo cargos de tecnología; `todas` = sin filtro */
  area: z.enum(["tecnologia", "todas"]).default("tecnologia").transform(() => "tecnologia" as const), // la app es solo del sector (19-dic-2026)
  sort: z.enum(["relevancia", "recientes", "encaje"]).default("relevancia"),
  /** solo las que hacen match (encaje ≥ MATCH_MIN); necesita el CV */
  onlyMatches: z.boolean().default(false),
  /** identificador aleatorio de quien aceptó «Para mí»: permite reordenar SUAVEMENTE según lo que ha abierto, guardado o descartado */
  anonId: z.string().uuid().optional(),
  /** solo las seleccionadas por Sooosh (las cargadas y revisadas desde el panel) */
  curated: z.boolean().default(false),
  types: z.array(z.enum(EMPLOYMENT_IDS)).max(8).default([]),
  levels: z.array(z.enum(LEVEL_IDS)).max(8).default([]),
  skills: z.array(z.enum(SKILL_FILTERS)).max(SKILL_FILTERS.length).default([]),
  withSalary: z.boolean().default(false),
  /** solo las de las últimas 48 horas (pestaña «Nuevas ofertas») */
  fresh: z.boolean().default(false),
  /** tanda de resultados (cargar más en escritorio): 1 = 30, 2 = 60… */
  page: z.number().int().min(1).max(5).default(1),
  /** solo las guardadas: ids de las ofertas (ignora región, área y texto) */
  savedIds: z.array(z.string().uuid()).max(100).optional(),
  /** hora (ms) de la última visita: devuelve cuántas ofertas entraron después (`newCount`) */
  since: z.number().int().positive().optional(),
  /** solo las que entraron después de `since` */
  onlyNew: z.boolean().optional(),
  /** «Encontradas hoy»: hora (ms) en que empezó el día de la persona; devuelve TODO lo que entró desde entonces hasta este instante (sin memoria, sin paginar) */
  ranges: z.array(z.object({ key: z.string().max(20), from: z.number().int().positive(), to: z.number().int().positive().optional(), limit: z.number().int().min(1).max(300) })).max(8).optional(),
  /** El CV de quien busca (opcional): solo sirve para calcular el encaje; no se guarda en ningún lado. */
  cv: z.unknown().optional(),
})

const PAGE = 30
/** Las mismas búsquedas (sin el CV de por medio) se repiten mucho —cada vez que se abre el buscador, se cambia de pestaña o se vuelve atrás—: 2 minutos de memoria. */
const searchMemo = createMemo<Awaited<ReturnType<typeof searchJobs>>>({ ttlMs: 120_000, max: 300 })
/** Cuántas candidatas se puntúan cuando hay que ordenar o filtrar por encaje (≈ 8 ms cada una la primera vez; luego, de caché). */
const POOL = 80

/**
 * Buscador público de ofertas activas. Filtra por región, área (tecnología) y modalidad, busca por texto (sin tildes) y por significado
 * (bge-m3 local) y, si recibe el CV, calcula el encaje de cada oferta con las reglas del motor de coincidencia (sin IA, sin red).
 * Para ordenar por encaje o mostrar solo los match se puntúa un conjunto más grande (POOL) y luego se recorta a la página.
 */
export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ error: "Búsqueda inválida." }, { status: 400 })
  const { region, q, mode, area, sort, onlyMatches, fast, curated, page, types, levels, skills, withSalary, fresh, since, onlyNew, ranges } = parsed.data
  const sinceDate = since ? new Date(since) : undefined
  const size = PAGE * page
  const cv = parsed.data.cv ? cvSchema.safeParse(parsed.data.cv) : null
  const profile = cv?.success ? cv.data : null
  if (ranges && !parsed.data.savedIds) {
    // «Encontradas hoy», «Ayer», «Esta semana»…: tramos de lo que entró a Sooosh, siempre al instante (sin memoria) y nunca más de 70 días atrás (por si el reloj del aparato está mal).
    const floor = Date.now() - 70 * 86_400_000
    try {
      // Los cargos que la persona dijo que le interesan (Ajustes) van primero dentro de cada tramo (Juan, 31-dic-2026: un diseñador abría el feed con «Senior Backend Engineer»).
      const user = await getCurrentUser().catch(() => null)
      const interests = user ? await getProfile(user.id).catch(() => null) : null
      const preferFamilies = familiesOfInterests(interests?.roleInterests ?? [])
      const groups = await Promise.all(
        ranges.map(async (g) => {
          const { jobs } = await withDb((db) => searchJobs(db, { region, q: undefined, mode, area, curated, types, levels, skills, withSalary, preferFamilies, createdAfter: new Date(Math.max(g.from, floor)), createdBefore: g.to ? new Date(g.to) : undefined, limit: g.limit }))
          // Con cargos de interés se respeta el orden de la base (los suyos primero); sin ellos, por fecha de entrada como siempre.
          return { key: g.key, jobs: rankByFit(jobs, profile, preferFamilies.length ? "relevancia" : "recientes") }
        }),
      )
      return NextResponse.json({ groups, asOf: Date.now() }, { headers: { "Cache-Control": "no-store" } })
    } catch (e) {
      console.error("[search:ranges]", e)
      return NextResponse.json({ error: "No se pudo cargar lo reciente." }, { status: 502 })
    }
  }
  try {
    if (parsed.data.savedIds) {
      const saved = rankByFit(await withDb((db) => getJobCards(db, parsed.data.savedIds ?? [])), profile, "relevancia")
      return NextResponse.json({ jobs: saved, semantic: false, hasCv: !!profile, matches: null, matchMin: MATCH_MIN, scored: null, total: saved.length })
    }
    const embedding = q && !fast ? await embedQuery(q, AbortSignal.timeout(8000)).catch(() => null) : null
    const wide = !!profile && (sort === "encaje" || onlyMatches)
    // Sin texto de búsqueda, las candidatas son las más cercanas al CV (vectores); con texto, las del texto y el significado.
    const profileEmbedding = wide && !q && profile ? await embedProfile(profile, AbortSignal.timeout(8000)).catch(() => null) : null
    // Sin texto y sin ordenar por encaje: paginación real (cada tanda trae solo sus 30 filas). Con texto o por encaje se amplía la ventana (hasta 5 tandas).
    const paged = !q && !wide
    const params = { region, q, mode, area, curated, types, levels, skills, withSalary, fresh, createdAfter: onlyNew ? sinceDate : undefined, offset: paged ? (page - 1) * PAGE : undefined, limit: paged ? PAGE : wide ? Math.max(POOL, size) : size, embedding: embedding ?? undefined, profileEmbedding: profileEmbedding ?? undefined }
    // Lo que depende del CV (el vector del perfil) no se guarda en memoria; lo demás sí.
    const run = () => withDb((db) => searchJobs(db, params))
    const { jobs, semantic, total, consumed } = profileEmbedding ? await run() : await searchMemo(JSON.stringify([region, q ?? "", mode ?? "", area, curated, types, levels, skills, withSalary, fresh, since ?? null, onlyNew ?? false, params.offset ?? null, params.limit, !!embedding]), run)
    const newCount = sinceDate && !onlyNew && !q ? await withDb((db) => countNewJobs(db, params, sinceDate)).catch(() => null) : null
    let ranked = rankByFit(jobs, profile, sort)
    // «Para mí»: con consentimiento personal y suficientes señales, la lista por relevancia se reordena suavemente según su gusto.
    let personalized = false
    if (sort === "relevancia" && parsed.data.anonId) {
      const rows = await withDb((db) => affinityFor(db, parsed.data.anonId!)).catch(() => [])
      const re = personalize(ranked, rows)
      personalized = re !== ranked
      ranked = re
    }
    const matches = ranked.filter((j) => j.fit?.match).length
    if (profile && onlyMatches) ranked = ranked.filter((j) => j.fit?.match)
    // Con «solo match» el total es el de ofertas que hacen match entre las candidatas; si no, el de todas las que cumplen los filtros.
    return NextResponse.json({ jobs: ranked.slice(0, paged ? PAGE : size), paged, consumed: consumed ?? null, semantic, hasCv: !!profile, matches: profile ? matches : null, matchMin: MATCH_MIN, scored: wide ? jobs.length : null, personalized, newCount, total: profile && onlyMatches ? matches : total })
  } catch (e) {
    console.error("[search]", e)
    return NextResponse.json({ error: "No se pudo buscar ofertas ahora. Inténtalo de nuevo." }, { status: 502 })
  }
}
