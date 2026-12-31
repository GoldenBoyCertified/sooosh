/**
 * Puntaje de calidad de una oferta, de 0 a 100 (31-dic-2026; criterios en `docs/CALIDAD-DE-OFERTAS.md`).
 * Mide la OFERTA (igual para todas las personas), no el encaje con un CV. Es una función pura: sin red, sin base, sin IA.
 *
 * ETAPA SOMBRA: el puntaje se calcula y se guarda (`jobs.quality`, `jobs.quality_why`) pero NADA lo lee todavía: no ordena,
 * no oculta y no se muestra. Primero se revisa su distribución a mano; solo después se usa.
 *
 * Familias (suman 90 puntos «medidos»; la de «uso real», 10 más, espera a tener datos de uso y por ahora no cuenta):
 *   contenido 30 · transparencia 25 · frescura 20 · confianza 15  → se escala a 100.
 */
export type QualityInput = {
  title: string
  company?: string | null
  country?: string | null
  locationText?: string | null
  workMode?: string | null
  employmentType?: string | null
  seniority?: string | null
  roleFamily?: string | null
  skills?: string[] | null
  salary?: unknown
  apply?: { url?: string; email?: string; emails?: string[] } | null
  offer?: { description?: string[]; requirements?: string[]; responsibilities?: string[] } | null
  postedAt?: string | Date | null
  createdAt?: string | Date | null
  lastSeenAt?: string | Date | null
  sourceKey?: string | null
  origin?: string | null
  linkCheckedAt?: string | Date | null
  linkStrikes?: number | null
}

export type QualityResult = { score: number; why: string[] }

/** Umbrales de la señal que ve la persona (`qualitySignal`) y del orden del buscador. */
export const QUALITY_COMPLETE_FROM = 70
export const QUALITY_POOR_BELOW = 40
/** Interruptor del orden por calidad en el buscador (etapa «orden»): en `false` el orden vuelve a ser solo por fecha. */
export const QUALITY_ORDER = true
/** Por debajo de este puntaje (y sin protección) la oferta no entra a la base (etapa «embudo»). Interruptor: `QUALITY_FUNNEL`. */
export const QUALITY_FUNNEL_BELOW = 25
export const QUALITY_FUNNEL = true

/** La señal visible de una oferta: «complete» (≥ 70), «poor» (< 40) o null (lo normal, sin marca). Una bolsa de talento no es «poor»: ya lleva su propia marca. */
export function qualitySignal(quality: number | null | undefined, title: string): "complete" | "poor" | null {
  if (typeof quality !== "number") return null
  if (quality >= QUALITY_COMPLETE_FROM) return "complete"
  if (quality < QUALITY_POOR_BELOW && !isTalentPool(title)) return "poor"
  return null
}

const DAY = 86_400_000
/** Empresas que ocultan su nombre: sin nombre no hay a quién preguntar. */
const HIDDEN_COMPANY = /^(confidencial|an[oó]nim[oa]|importante empresa|empresa (confidencial|reservada|l[ií]der)|reservad[oa]|n\/?a|-+)$|importante (empresa|compa[ñn][ií]a)|empresa del sector/i
/** Bolsas de talento y «comunidades»: no son un puesto (p. ej. «Duckworks Talent Network», «Data Community», «Não encontrou a sua vaga»). */
const TALENT_POOL = /talent (network|community|pool|pipeline)|\bcommunity$|n[ãa]o encontrou|banco de talentos?|general application|no encontraste (tu|la) (vacante|oferta)/i
/** ¿El título es de una bolsa de talento (no un puesto concreto)? Lo usan el puntaje y la marca «Bolsa de talento» de la tarjeta. */
export const isTalentPool = (title: string): boolean => TALENT_POOL.test(title)
const PLACEHOLDER = /\bTBD\b|lorem ipsum|texto de relleno|por definir/i

const ms = (d?: string | Date | null) => {
  if (!d) return null
  const t = d instanceof Date ? d.getTime() : Date.parse(d)
  return Number.isFinite(t) ? t : null
}
const size = (a?: string[] | null) => (a ?? []).filter((x) => typeof x === "string" && x.trim()).length

export function scoreJob(i: QualityInput, now: number = Date.now()): QualityResult {
  const parts: { pts: number; text: string }[] = []
  const add = (pts: number, text: string) => parts.push({ pts, text })
  const o = i.offer ?? {}
  const dlen = (o.description ?? []).join(" ").trim().length
  const req = size(o.requirements)
  const resp = size(o.responsibilities)
  const nsk = size(i.skills)

  // Contenido (30): ¿se entiende qué hay que hacer?
  // Los portales chilenos suelen traer la oferta estructurada (muchos requisitos y responsabilidades) y la descripción vacía: eso también es contenido.
  if (dlen >= 400) add(10, "Descripción completa")
  else if (dlen >= 200 || req + resp >= 5) add(5, dlen >= 200 ? "Descripción corta" : "Oferta estructurada")
  else add(0, "Casi sin descripción")
  if (dlen < 100 && req + resp === 0) add(-8, "Texto mínimo")
  if (req) add(6, "Trae requisitos")
  if (resp) add(6, "Trae responsabilidades")
  if (nsk) add(4, "Habilidades claras")
  if (i.roleFamily && i.roleFamily !== "otro") add(2, "Cargo reconocido")
  if (i.seniority) add(2, "Nivel indicado")

  // Transparencia (25): ¿dice lo que hace falta para decidir?
  const company = (i.company ?? "").trim()
  const realCompany = company.length >= 2 && !HIDDEN_COMPANY.test(company)
  if (realCompany) add(8, "Empresa identificada")
  else add(0, "Empresa sin nombre")
  // Ocultar el nombre es normal en algunos portales (Trabajando.com): resta, pero no hunde una oferta con contenido.
  if (i.salary) add(8, "Publica salario")
  if (i.workMode) add(2, "Modalidad indicada")
  if (i.country || (i.locationText ?? "").trim()) add(3, "Ubicación indicada")
  if (i.employmentType) add(2, "Contrato indicado")
  if (i.apply && (i.apply.url || i.apply.email || i.apply.emails?.length)) add(2, "Vía de postulación clara")

  // Frescura (20): ¿sigue vigente? Edad desde que se publicó (o entró a Sooosh si la fuente no da fecha).
  const born = ms(i.postedAt) ?? ms(i.createdAt)
  const age = born === null ? null : Math.max(0, Math.floor((now - born) / DAY))
  if (age === null) add(10, "Sin fecha de publicación")
  else if (age <= 14) add(20, "Publicada hace poco")
  else if (age <= 45) add(14, "Publicada este mes")
  else if (age <= 90) add(6, "Lleva más de 45 días")
  else add(0, "Lleva más de 90 días")
  const seen = ms(i.lastSeenAt)
  // Los portales solo se leen buscando ofertas NUEVAS: nunca vuelven a «verse», así que allí no verse no dice nada. Solo cuenta en fuentes que se releen completas.
  if (i.origin === "feed" && !(i.sourceKey ?? "").startsWith("portal:") && seen !== null && now - seen > 3 * DAY) add(-10, "Su fuente ya no la lista")

  // Confianza (15): ¿es de fiar?
  const key = i.sourceKey ?? ""
  if (!key || i.origin === "manual") add(8, "Cargada a mano")
  else if (key.startsWith("remote:")) add(2, "De un agregador")
  else if (key.startsWith("portal:") && key !== "portal:buk") add(4, "De un portal")
  else add(8, "Directa de la empresa")
  if (age === null || age <= 90) add(realCompany ? 4 : 2, "Sin señales de oferta fantasma")
  if (i.linkCheckedAt && !(i.linkStrikes ?? 0)) add(3, "Enlace verificado")

  // Penalizaciones
  if (PLACEHOLDER.test(`${i.title} ${(o.description ?? []).join(" ")}`)) add(-10, "Texto de relleno")
  if (!/\p{L}/u.test(i.title)) add(-10, "Título sin letras")
  if (isTalentPool(i.title)) add(-25, "Bolsa de talento, no un puesto")

  const raw = parts.reduce((s, p) => s + p.pts, 0)
  const score = Math.max(0, Math.min(100, Math.round((raw * 100) / 90)))
  // Las tres señales que más pesaron (a favor o en contra), para explicar el puntaje.
  const why = [...parts]
    .filter((p) => p.pts !== 0 || p.text === "Casi sin descripción" || p.text === "Empresa sin nombre")
    .sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts))
    .slice(0, 3)
    .map((p) => p.text)
  return { score, why }
}

/** Igual que `scoreJob` pero nunca lanza (la ingesta no puede romperse por esto): ante un error devuelve null. */
export function safeScore(i: QualityInput): QualityResult | null {
  try {
    return scoreJob(i)
  } catch {
    return null
  }
}
