import { and, asc, eq, isNull, or, sql } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { companyCandidates } from "@/lib/db/schema"
import { fold } from "@/lib/keywords/normalize"
import { inspectCareers, type CareerSite } from "./career-page"
import { addCompany } from "./companies"
import { detectBoard, readPage, type Detected, type Opts } from "./detect"
import { platformOf } from "./platforms"

/**
 * Empresas candidatas (plan de cobertura, 21-dic-2026): se descubren POR NOMBRE o por dominio —no adivinando el tablero— y avanzan:
 * descubierta → dominio_hallado → pagina_hallada → ats_detectado → activa. Sin tablero que leer quedan en `sin_tablero` y se revisan de nuevo cada semana
 * (una startup que hoy no contrata puede abrir su página mañana). Todo respeta `robots.txt` y se identifica como SoooshBot (`readPage`).
 */
export type CandidateStatus = "descubierta" | "dominio_hallado" | "pagina_hallada" | "ats_detectado" | "activa" | "sin_tablero" | "descartada"
export type Probe = { status: CandidateStatus; domain?: string; careersUrl?: string; board?: Detected; platform?: string; note?: string; /** sin API, pero sus vacantes publican JSON-LD: las lee `fetchCareerPages` */ page?: boolean }

const TLDS = ["com", "co", "com.co", "io", "ai", "app", "co.uk"]
const PATHS = ["/careers", "/jobs", "/trabaja-con-nosotros", "/empleo", "/talento", "/unete", "/join-us", "/about/careers"]
const SUBS = ["careers", "jobs", "trabaja", "talento"]

export const slugOf = (name: string): string => fold(name).replace(/[^a-z0-9]+/g, "")

/** Posibles dominios de una empresa por su nombre. */
export const domainGuesses = (name: string): string[] => {
  const s = slugOf(name)
  return s.length >= 3 ? TLDS.map((t) => `${s}.${t}`) : []
}

/** Páginas donde una empresa suele tener su empleo, de la más probable a la menos. */
export const careerUrls = (domain: string): string[] => [...PATHS.map((p) => `https://${domain}${p}`), ...SUBS.map((s) => `https://${s}.${domain}`), `https://${domain}`]

const titleOf = (html: string) => fold([html.match(/<title[^>]*>([^<]{0,200})/i)?.[1], html.match(/og:site_name["'][^>]+content=["']([^"']{0,80})/i)?.[1]].filter(Boolean).join(" "))

/** El primer dominio que responde y que menciona a la empresa en su título (evita quedarse con una homónima). */
export async function resolveDomain(name: string, opts: Opts = {}): Promise<string | null> {
  const first = fold(name).split(/[^a-z0-9]+/).filter(Boolean)[0] ?? ""
  for (const d of domainGuesses(name)) {
    try {
      const page = await readPage(`https://${d}`, opts)
      if (titleOf(page.html).includes(first) && first.length >= 3) return d
    } catch {
      /* no responde o no deja leer: se prueba el siguiente */
    }
  }
  return null
}

/** Con un dominio: busca su página de empleo y, en ella, un tablero que sepamos leer. */
export async function probeDomain(domain: string, name: string, opts: Opts = {}): Promise<Probe> {
  let careersUrl: string | undefined
  let platform: string | undefined
  for (const url of careerUrls(domain)) {
    try {
      const board = await detectBoard(url, opts)
      const isRoot = url === `https://${domain}`
      if (!isRoot) careersUrl ??= url
      if (board) return { status: board.sector > 0 ? "ats_detectado" : "pagina_hallada", domain, careersUrl: url, board }
    } catch (e) {
      // Un sistema reconocido pero que no sabemos leer: se anota cuál es.
      const known = platformOf(url)
      if (known) platform = known.name
      if (e instanceof Error && /Reconocimos/.test(e.message) && url !== `https://${domain}`) careersUrl ??= url
      continue
    }
  }
  // Se mira también la portada: a veces enlaza a un sistema cerrado (iCIMS, Jobvite…) sin que se pueda leer.
  if (!careersUrl) {
    try {
      const page = await readPage(`https://${domain}`, opts)
      const m = page.html.match(/https?:\/\/[^"'\s<>)]+/g)?.map((u) => platformOf(u)).find((p) => p && p.status !== "readable")
      if (m) platform = m.name
    } catch {
      /* sin portada legible */
    }
  }
  if (careersUrl) {
    const i = await inspectCareers(careersUrl, opts).catch(() => null)
    if (i && i.jsonLdLinks > 0) return { status: "activa", domain, careersUrl, page: true, platform }
  }
  return careersUrl || platform ? { status: "pagina_hallada", domain, careersUrl, platform, note: platform ? `Usa ${platform}` : `Sin tablero reconocido en ${name}` } : { status: "sin_tablero", domain }
}

export async function probeCandidate(name: string, domain: string | null, opts: Opts = {}): Promise<Probe> {
  const d = domain ?? (await resolveDomain(name, opts))
  if (!d) return { status: "descubierta", note: "No se halló el dominio" }
  return probeDomain(d, name, opts)
}

// — Base de datos —

export async function addCandidates(db: Db, rows: { name: string; domain?: string; country?: string; origin?: string }[]): Promise<number> {
  if (!rows.length) return 0
  const r = await db.insert(companyCandidates).values(rows.map((x) => ({ name: x.name.trim(), domain: x.domain?.toLowerCase() ?? null, country: x.country ?? null, origin: x.origin ?? "manual" }))).onConflictDoNothing().returning({ id: companyCandidates.id })
  return r.length
}

/** Las que toca revisar: nunca revisadas primero; después las que llevan más tiempo sin revisarse (las `sin_tablero` cada semana). */
export async function dueCandidates(db: Db, limit: number, weekMs = 7 * 86_400_000) {
  const cutoff = new Date(Date.now() - weekMs).toISOString()
  return db
    .select()
    .from(companyCandidates)
    .where(and(sql`${companyCandidates.status} not in ('activa','descartada','ats_detectado')`, or(isNull(companyCandidates.checkedAt), sql`${companyCandidates.checkedAt} < ${cutoff}`)))
    // Colombia primero (es el país donde falta oferta), luego las nunca revisadas y las que llevan más sin revisarse.
    .orderBy(sql`(${companyCandidates.country} = 'CO') desc nulls last`, sql`${companyCandidates.checkedAt} asc nulls first`, asc(companyCandidates.createdAt))
    .limit(limit)
}

/** Guarda el resultado de revisar una candidata y, si hay un tablero con ofertas del sector, la promueve al directorio de empresas. */
export async function saveProbe(db: Db, id: string, name: string, p: Probe, promote = true): Promise<CandidateStatus> {
  let status = p.status
  let ats: string | null = null
  let token: string | null = null
  if (p.page && promote) ats = "pagina"
  else if (p.page) status = "pagina_hallada"
  if (p.board) {
    ats = p.board.ats
    token = p.board.token
    if (promote && p.board.sector > 0) {
      await addCompany(db, { ats: p.board.ats, token: p.board.token, name, note: "hallada por dominio (candidatas)" })
      status = "activa"
    }
  }
  await db
    .update(companyCandidates)
    .set({ status, domain: p.domain ?? sql`${companyCandidates.domain}`, careersUrl: p.careersUrl ?? null, ats, token, platform: p.platform ?? null, note: p.note ?? null, checkedAt: sql`now()` })
    .where(eq(companyCandidates.id, id))
  return status
}

/**
 * Revisa candidatas por tandas hasta agotar el tiempo (lo corre la fase `candidates` de `pnpm sync`; antes solo corría a mano y 641 llevaban sin revisarse desde el 28-dic).
 * Una candidata que cuelga se corta a los 60 s y queda para la semana siguiente. Las que tienen un tablero con ofertas del sector se promueven al directorio y se leen en la
 * próxima lectura de empresas.
 */
export async function probeDue(db: Db, opts: { minutes: number; pauseMs?: number; log?: (line: string) => void }): Promise<{ checked: number; promoted: number; pages: number; none: number }> {
  const deadline = Date.now() + opts.minutes * 60_000
  const out = { checked: 0, promoted: 0, pages: 0, none: 0 }
  const pause = opts.pauseMs ?? 1000
  while (Date.now() < deadline) {
    const due = await dueCandidates(db, 10)
    if (!due.length) break
    for (const row of due) {
      if (Date.now() >= deadline) break
      await new Promise((r) => setTimeout(r, pause))
      const probe = await Promise.race([
        probeCandidate(row.name, row.domain),
        new Promise<Probe>((r) => setTimeout(() => r({ status: "descubierta", note: "Se agotó el tiempo al revisarla" }), 60_000)),
      ]).catch((e): Probe => ({ status: "descubierta", note: String((e as Error).message ?? e).slice(0, 120) }))
      const status = await saveProbe(db, row.id, row.name, probe, true)
      out.checked++
      if (status === "activa") (out.promoted++, opts.log?.(`  + ${row.name}${probe.board ? ` → ${probe.board.ats}:${probe.board.token} (${probe.board.sector} del sector)` : ""}`))
      else if (status === "pagina_hallada") out.pages++
      else if (status === "sin_tablero") out.none++
    }
  }
  return out
}

export async function candidateStats(db: Db): Promise<{ status: string; n: number }[]> {
  return db.select({ status: companyCandidates.status, n: sql<number>`count(*)::int` }).from(companyCandidates).groupBy(companyCandidates.status).orderBy(sql`count(*) desc`)
}

/** Medidor de cobertura: ofertas activas por país y por fuente (dónde somos cortos). */
export async function coverage(db: Db): Promise<{ countries: { country: string; n: number }[]; sources: { source: string; n: number }[] }> {
  const countries = (await db.execute(sql`select coalesce(country, '?') as country, count(*)::int as n from jobs where status = 'activa' group by 1 order by 2 desc`)) as unknown as { country: string; n: number }[]
  const sources = (await db.execute(sql`select split_part(coalesce(source_key, '?'), ':', 1) as source, count(*)::int as n from jobs where status = 'activa' group by 1 order by 2 desc`)) as unknown as { source: string; n: number }[]
  return { countries: [...countries], sources: [...sources] }
}

/** Las páginas propias que sabemos leer (`ats = 'pagina'`). */
export async function careerSites(db: Db): Promise<CareerSite[]> {
  const rows = await db.select().from(companyCandidates).where(and(eq(companyCandidates.status, "activa"), eq(companyCandidates.ats, "pagina")))
  return rows.flatMap((r) => (r.careersUrl ? [{ name: r.name, url: r.careersUrl, country: r.country ?? undefined }] : []))
}
