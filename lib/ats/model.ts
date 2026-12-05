import { fold } from "@/lib/keywords/normalize"
import { splitHeadline } from "@/lib/cv/headline"
import { comparable, type AtsExtras } from "./enrich"
import type { CV } from "@/lib/schemas/cv"
import { formatDate, formatRange, sortKey, type DateIssue } from "./dates"
import { languagesLine } from "@/lib/cv/language-names"
import { availabilityLines } from "@/lib/cv/availability"
import { ATS_HEADINGS, ATS_LABELS, ATS_ORDER, type AtsLang, type AtsSectionKey } from "./headings"
import { detectLang, type LangDetection } from "./lang"

/**
 * Modelo del CV en formato ATS (Fase A2). Lo arma el CÓDIGO, no la IA: orden fijo de secciones, encabezados estándar, separadores ` | ` y ` — `,
 * fechas «Mes Año», habilidades separadas por comas y viñetas simples. Todo el contenido sale del CV que subió la persona; lo único que se
 * añade son los textos fijos de `ATS_HEADINGS`/`ATS_LABELS`. Ver docs/CONOCIMIENTO-ATS.md (§3 reglas, §5 plantilla).
 */
/** `indent`: el bloque va sangrado bajo el nombre de la empresa (cargos de una misma empresa agrupados). */
export type AtsBlock = { kind: "entry"; head: string; /** las fechas del puesto en su propia línea, ARRIBA del cargo y la empresa (diseño «Fechas arriba»); entonces `head` va sin fechas */ dateLine?: string; lines: string[]; bullets: string[]; indent?: boolean; /** solo esta parte del inicio de `head` va en negrita (p. ej. el título de un estudio, no la institución ni las fechas); el texto no cambia */ boldHead?: string } | { kind: "para"; text: string; /** el inicio del texto que va en negrita (p. ej. «Diseño:» en una línea de habilidades); debe ser el comienzo de `text` */ boldPrefix?: string; /** espacio extra debajo: separa los párrafos de un texto largo (el resumen) */ gap?: boolean }
export type AtsSection = { key: AtsSectionKey; title: string; blocks: AtsBlock[] }

/** Los ajustes que la persona puede aceptar o rechazar (lib/ats/adjustments.ts). `skip` en `buildAtsDoc` deja ese ajuste sin aplicar: con todos saltados sale el contenido tal como venía. */
export type AdjustmentId = "extras" | "dates" | "titles" | "order" | "summary" | "dedupe" | "ai-summary"
export const ADJUSTMENT_IDS: readonly AdjustmentId[] = ["extras", "dates", "titles", "order", "summary", "dedupe", "ai-summary"]

export type AtsWarningCode = "lang-undetermined" | "lang-other" | "date-year-only" | "date-unparsed" | "order-kept" | "no-experience" | "no-contact" | "summary-missing" | "title-abbrev" | "summary-cut" | "extras-used"
export type AtsWarning = { code: AtsWarningCode; message: string }

export type AtsDoc = {
  lang: AtsLang
  langDetection: LangDetection
  name: string
  /** El nombre tal como lo escribió la persona: con los títulos en MAYÚSCULAS el `name` también va en mayúsculas, pero el nombre del archivo usa este. */
  plainName?: string
  /** Cargo o titular del original (una línea bajo el nombre), si lo traía. */
  /** Título y titulares juntos con « | » (para el nombre del archivo y los documentos guardados antes). */
  headline: string
  /** El título profesional, en su propia línea bajo el nombre (Juan, 4-dic-2026). Los documentos guardados antes no lo traen: se usa `headline` en una sola línea. */
  headlineTitle?: string
  /** Los titulares (frases que complementan el título) en la línea siguiente, separados por « | ». */
  headlineTaglines?: string
  /** Línea de contacto: «Ciudad | Teléfono | correo | enlaces». */
  contact: string
  /** Rol para el nombre del archivo: el titular, o el cargo más reciente. */
  fileRole: string
  sections: AtsSection[]
  summarySource: "cv" | "ia" | "none"
  warnings: AtsWarning[]
}

const BULLET_LEAD = /^(?:[\s•·▪▫■□◦‣⁃●○◆◇➢➤►▶*\-–—]+|[+«»]\s+)+/
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim()
export const cleanBullet = (s: string) => oneLine(s.replace(BULLET_LEAD, ""))
/** Rangos de años con guion corto → guion largo (ATS-E3). Solo puntuación; no cambia ningún dato. */
const dashRanges = (s: string) => s.replace(/((?:19|20)\d{2})\s+-\s+((?:19|20)\d{2}|Presente|Present|Actual\w*|Current)/g, "$1 – $2")
/** Un enlace como se escribe en un CV: sin «https://» ni «/» final («linkedin.com/in/ana»). El lector del ATS lo reconoce igual y la hoja se ve limpia (Juan, 4-dic-2026). */
export const bareUrl = (u: string | undefined) => (u ? oneLine(u).replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/\/+$/, "") : undefined)
const clean = (xs: (string | undefined)[]) => xs.map((x) => (x ? oneLine(x) : "")).filter(Boolean)

function dedupe(xs: string[]): string[] {
  const seen = new Set<string>()
  return xs.filter((x) => {
    const k = fold(x)
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/**
 * Orden cronológico inverso (ATS-S4). Lo que NO trae fecha (un curso sin año, por ejemplo) no impide ordenar: queda al final en su orden
 * original y no genera aviso. Solo si alguna fecha está escrita pero no se entiende («verano») se respeta el orden del original y se avisa.
 */
function reverseChrono<T>(items: T[], start: (t: T) => string | undefined, end: (t: T) => string | undefined): { items: T[]; kept: boolean } {
  const keyed = items.map((it, i) => {
    const s = sortKey(start(it), "start")
    const e = sortKey(end(it), "end")
    const written = !!(start(it)?.trim() || end(it)?.trim())
    return { it, i, s, e: e ?? s, written }
  })
  if (keyed.some((k) => k.e == null && k.written)) return { items, kept: items.length > 1 }
  const dated = keyed.filter((k) => k.e != null).sort((a, b) => (b.e as number) - (a.e as number) || (b.s ?? 0) - (a.s ?? 0) || a.i - b.i)
  const undated = keyed.filter((k) => k.e == null)
  return { items: [...dated, ...undated].map((k) => k.it), kept: false }
}

/** Abreviaturas de cargo que los ATS leen peor (ATS-E10: «Sr. Account Exec» frente a «Senior Account Executive»). Solo las inequívocas. */
const TITLE_ABBREV: Record<string, string> = { sr: "Senior", jr: "Junior", ssr: "Semi Senior" }
const ABBREV_RE = /(?<![\p{L}\d])(sr|jr|ssr)\.?(?![\p{L}\d])/giu

/** Escribe completas las abreviaturas de un cargo; devuelve el texto y lo que cambió. */
export function spellTitle(title: string): { text: string; changed: { from: string; to: string }[] } {
  const changed: { from: string; to: string }[] = []
  const text = title.replace(ABBREV_RE, (m, k: string) => {
    const to = TITLE_ABBREV[k.toLowerCase()]
    changed.push({ from: m, to })
    return to
  })
  return { text, changed }
}

const ISSUE_TEXT: Record<DateIssue, { code: AtsWarningCode; text: (raw: string) => string }> = {
  "year-only": { code: "date-year-only", text: (r) => `La fecha «${r}» solo trae el año: no se agregó un mes que el CV no dice.` },
  unparsed: { code: "date-unparsed", text: (r) => `No se entendió la fecha «${r}»: se dejó tal cual.` },
}

const SKILLS_NOISE_ITEM = 40
const SKILLS_NOISE_TOTAL = 60
/** El análisis general a veces vuelca párrafos o porcentajes en «habilidades»: se reconoce por ítems largos o por cantidades absurdas. */
export function skillsLookBroken(cv: CV): boolean {
  const items = cv.skills.flatMap((g) => g.items)
  return items.length > SKILLS_NOISE_TOTAL || items.some((i) => i.length > SKILLS_NOISE_ITEM || /\d+\s*%/.test(i))
}

const SUMMARY_MAX_CHARS = 400
const SUMMARY_MAX_SENTENCES = 4
/** Un resumen largo se corta en una frase completa (ATS-S3: 2–4 líneas). Solo quita frases del final; no reescribe nada. */
export function trimSummary(text: string): { text: string; cut: boolean } {
  // Una frase termina en «. », «! » o «? » (o al final del texto): «Next.js», «3.5» o «e.g.» dentro de una frase NO la parten. Antes, «Next.js» hacía que la regex saltara
  // el inicio del resumen y quedara empezando en «js y TypeScript.» (hallado en el banco de calidad, 30-nov-2026).
  const sentences = text.match(/\S[\s\S]*?(?:[.!?]+(?=\s|$)|$)/g)?.map((x) => x.trim()).filter(Boolean) ?? [text]
  const kept: string[] = []
  for (const s of sentences) {
    if (kept.length >= SUMMARY_MAX_SENTENCES || [...kept, s].join(" ").length > SUMMARY_MAX_CHARS) break
    kept.push(s)
  }
  const out = kept.length ? kept.join(" ") : text.slice(0, SUMMARY_MAX_CHARS)
  return { text: out, cut: out.length < text.length }
}

const companyHits = (extras: AtsExtras | undefined, company: string) => {
  const c = comparable(company)
  return (extras?.roles ?? []).filter((r) => {
    const x = comparable(r.company)
    return !!x && !!c && (x === c || x.includes(c) || c.includes(x))
  })
}
const roleMatches = (r: { role?: string }, role: string) => {
  if (!r.role) return false
  const a = comparable(r.role)
  const b = comparable(role)
  return !!a && !!b && (a === b || a.includes(b) || b.includes(a))
}

/**
 * El CV con lo que la lectura profunda recuperó del texto original (A5): viñetas de los puestos que quedaron vacíos, habilidades cuando
 * el análisis general las rompió y proyectos si no había. Nunca pisa lo que ya estaba bien. El verificador compara contra este CV.
 */
/** El análisis general rompió la experiencia: puestos sin viñetas o campos que son párrafos (empresa o cargo de más de 80 caracteres). */
export function experienceLooksBroken(cv: CV): boolean {
  if (!cv.experience.length) return false
  const empty = cv.experience.filter((e) => !e.bullets.some((b) => cleanBullet(b))).length
  return empty / cv.experience.length >= 0.3 || cv.experience.some((e) => e.company.length > 80 || e.role.length > 80)
}

export function withExtras(cv: CV, extras: AtsExtras | undefined): CV {
  if (!extras) return cv
  // Con la experiencia rota, manda la lectura del texto original (cada campo está anclado a él); las fechas que no se pudieron anclar se toman del puesto del análisis general que coincide.
  const readRoles = extras.roles.filter((r) => r.role && comparable(r.role))
  if (experienceLooksBroken(cv) && readRoles.length >= 2) {
    const experience = readRoles.map((r) => {
      const twin = cv.experience.find((e) => companyHits({ ...extras, roles: [r] }, e.company).length && (roleMatches(r, e.role) || cv.experience.filter((x) => companyHits({ ...extras, roles: [r] }, x.company).length).length === 1))
      const year = (d?: string) => d?.match(/(?:19|20)\d{2}/)?.[0]
      const sameStart = !r.startDate || (!!twin && year(twin.startDate) === year(r.startDate))
      return { company: r.company, role: r.role as string, location: r.location, startDate: r.startDate ?? twin?.startDate ?? "", endDate: r.endDate ?? (sameStart ? twin?.endDate : undefined), bullets: r.bullets }
    })
    return { ...cv, experience, skills: skillsLookBroken(cv) && extras.skillGroups.length ? extras.skillGroups.map((g) => ({ category: g.category, items: g.items })) : cv.skills, projects: cv.projects.length ? cv.projects : extras.projects.map((p) => ({ name: p.name, description: p.description, technologies: [] as string[], bullets: [] as string[] })) }
  }
  const experience = cv.experience.map((e) => {
    if (e.bullets.some((b) => cleanBullet(b))) return e
    const hits = companyHits(extras, e.company)
    const pick = hits.find((h) => roleMatches(h, e.role)) ?? (hits.length === 1 && !hits[0].role ? hits[0] : undefined)
    return pick?.bullets.length ? { ...e, bullets: pick.bullets } : e
  })
  const skills = skillsLookBroken(cv) && extras.skillGroups.length ? extras.skillGroups.map((g) => ({ category: g.category, items: g.items })) : cv.skills
  const projects = cv.projects.length ? cv.projects : extras.projects.map((p) => ({ name: p.name, description: p.description, technologies: [] as string[], bullets: [] as string[] }))
  return { ...cv, experience, skills, projects }
}

export function buildAtsDoc(original: CV, opts: { lang?: AtsLang; summary?: string; extras?: AtsExtras; /** títulos de sección: en negrita (lo habitual) o en MAYÚSCULAS (diseño elegido en Ajustes) */ headings?: "bold" | "upper"; /** cargos CONSECUTIVOS de una misma empresa: una línea con la empresa y los cargos sangrados debajo (diseño elegido en Ajustes) */ groupRoles?: boolean; /** las fechas de cada puesto en su propia línea, arriba (diseño «Fechas de cada puesto: arriba») */ datesAbove?: boolean; /** cada puesto en UNA línea «Cargo | Empresa | Ciudad | fechas», sin encabezados de grupo ni sangría; un grupo con nombre global se anota entre paréntesis tras la empresa («Empresa (Matriz)») */ pipeRoles?: boolean; /** formato de la línea de cada puesto (diseño): «dash» (el de siempre), «pipes» (una línea) o «stacked» (cargo arriba; empleador, ciudad y fechas debajo); tiene prioridad sobre `pipeRoles` */ roleFormat?: "dash" | "pipes" | "stacked"; /** ajustes que NO se aplican (la persona los rechazó) */ skip?: ReadonlySet<AdjustmentId> } = {}): AtsDoc {
  const skip = opts.skip ?? new Set<AdjustmentId>()
  const dd = skip.has("dedupe") ? (xs: string[]) => xs : dedupe
  const cv = withExtras(original, skip.has("extras") ? undefined : opts.extras)
  const detection = detectLang(cv)
  const lang = opts.lang ?? detection.lang
  const warnings: AtsWarning[] = []
  const warn = (code: AtsWarningCode, message: string) => {
    if (!warnings.some((w) => w.code === code && w.message === message)) warnings.push({ code, message })
  }
  if (!opts.lang) {
    if (detection.detected === "otro") warn(detection.scores.es + detection.scores.en < 2 ? "lang-undetermined" : "lang-other", `No se pudo identificar el idioma del CV como español o inglés: se usó ${lang === "es" ? "español" : "inglés"} en los títulos de sección.`)
  }

  const range = (a: string | undefined, b: string | undefined) => {
    if (skip.has("dates")) return clean([a, b]).join(" – ")
    const r = formatRange(a, b, lang)
    for (const i of r.issues) warn(ISSUE_TEXT[i.issue].code, ISSUE_TEXT[i.issue].text(i.raw))
    return r.text
  }
  const title = (t: string) => {
    if (skip.has("titles")) return oneLine(t)
    const r = spellTitle(oneLine(t))
    for (const c of r.changed) warn("title-abbrev", `En el cargo «${oneLine(t)}» se escribió «${c.from}» como «${c.to}» (los ATS leen mejor los cargos sin abreviaturas). Revisa que sea lo que querías decir.`)
    return r.text
  }
  const withDate = (head: string, date: string) => (date ? `${head} | ${date}` : head)
  /** El encabezado de un puesto: con las fechas al final («Cargo — Empresa | fechas») o, con `datesAbove`, sin ellas y con la línea de fechas aparte. */
  const roleHead = (head: string, date: string): { head: string; dateLine?: string } => (opts.datesAbove && date ? { head, dateLine: date } : { head: withDate(head, date) })

  // Experiencia y educación en orden cronológico inverso
  const exp = skip.has("order") ? { items: cv.experience, kept: false } : reverseChrono(cv.experience, (e) => e.startDate, (e) => e.endDate)
  const edu = skip.has("order") ? { items: cv.education, kept: false } : reverseChrono(cv.education, (e) => e.startDate, (e) => e.endDate)
  if (exp.kept || edu.kept) warn("order-kept", "Alguna fecha del CV no se entiende (está escrita pero no se puede leer como mes y año): se respetó el orden del CV original.")

  let summaryRaw = (cv.summary?.trim() ? cv.summary : skip.has("ai-summary") ? undefined : opts.summary)?.trim()
  const summarySource: AtsDoc["summarySource"] = cv.summary?.trim() ? "cv" : !skip.has("ai-summary") && opts.summary?.trim() ? "ia" : "none"
  if (summaryRaw && summarySource === "cv") {
    const t = skip.has("summary") ? { text: summaryRaw, cut: false } : trimSummary(oneLine(summaryRaw))
    if (t.cut) warn("summary-cut", "Tu resumen era más largo que lo recomendado para ATS (2–4 líneas): se dejaron sus primeras frases completas, tal cual.")
    summaryRaw = t.text
  }
  const summaryText = summaryRaw
  // Un resumen escrito con párrafos (líneas en blanco) conserva sus párrafos; con el ajuste «Resumen más corto» (versión ATS) se junta en un solo párrafo, como antes.
  const summaryParas = summaryText && summarySource === "cv" && skip.has("summary") ? summaryText.split(/\n\s*\n/).map(oneLine).filter(Boolean) : summaryText ? [oneLine(summaryText)] : []

  // Lectura profunda (A5): lo que `withExtras` ya puso en el CV, más lo que el CV no tiene dónde guardar (nota de empresa, certificaciones, voluntariado).
  const extras = skip.has("extras") ? undefined : opts.extras
  const usedNotes = new Set<string>()
  const experienceEntries = exp.items.map((e) => {
    const hits = companyHits(extras, e.company).filter((h) => h.companyNote && !usedNotes.has(comparable(h.companyNote)))
    const note = (hits.find((h) => roleMatches(h, e.role)) ?? hits[0])?.companyNote
    if (note) usedNotes.add(comparable(note))
    return {
      e,
      block: {
        kind: "entry" as const,
        ...roleHead(`${title(e.role)} — ${clean([e.company, e.location]).join(", ")}`, range(e.startDate, e.endDate)),
        lines: e.description?.trim() ? [oneLine(e.description)] : note ? [dashRanges(oneLine(note))] : [],
        bullets: e.bullets.map(cleanBullet).filter(Boolean),
      } as AtsBlock,
    }
  })
  // Cargos consecutivos de una misma empresa (mismo nombre, sin distinguir mayúsculas ni signos): «Empresa, Lugar» y debajo cada cargo con sus fechas, sangrado. Solo se reordena lo que ya decía el CV.
  const experienceBlocks: AtsBlock[] = []
  const roleFormat = opts.roleFormat ?? (opts.pipeRoles ? "pipes" : "dash")
  if (roleFormat !== "dash") {
    // Una línea por puesto: «Cargo | Empresa | Ciudad | fechas». Si el puesto es de un grupo con nombre global (2 o más cargos), la empresa del puesto lleva entre paréntesis la matriz que la agrupa: «Empresa (Matriz)»; la descripción del grupo va una sola vez, bajo su primer cargo.
    const sizes = new Map<string, number>()
    for (const { e } of experienceEntries) if (e.groupId) sizes.set(e.groupId, (sizes.get(e.groupId) ?? 0) + 1)
    const described = new Set<string>()
    for (const { e, block } of experienceEntries) {
      if (block.kind !== "entry") continue
      const group = e.groupId && e.groupName?.trim() && (sizes.get(e.groupId) ?? 0) > 1 ? oneLine(e.groupName) : ""
      const company = oneLine(e.company)
      // La empresa del puesto va primero y la matriz que la agrupa, entre paréntesis y sin palabra de unión (Juan, 5-dic-2026: descartó «vía», «cliente» y «proyecto»): «Ueno bank (ITTI S.A.E.C.A)».
      const hasParent = !!group && comparable(group) !== comparable(company)
      const employer = hasParent ? `${company} (${group})` : company
      const lines = [...block.lines]
      let head: string
      if (roleFormat === "stacked") {
        // Cargo solo arriba; debajo, «Empresa (Matriz) | Ciudad | fechas».
        head = title(e.role)
        lines.unshift(clean([employer, e.location, range(e.startDate, e.endDate)]).join(" | "))
      } else {
        // Una línea: «Cargo | Empresa (Matriz) | Ciudad | fechas».
        head = clean([title(e.role), employer, e.location, range(e.startDate, e.endDate)]).join(" | ")
      }
      if (group && e.groupDescription?.trim() && !described.has(e.groupId!)) (lines.push(oneLine(e.groupDescription)), described.add(e.groupId!))
      experienceBlocks.push({ kind: "entry", head, lines, bullets: block.bullets })
    }
  }
  for (let i = 0; roleFormat === "dash" && i < experienceEntries.length; i++) {
    const cur = experienceEntries[i]
    if (!opts.groupRoles) {
      experienceBlocks.push(cur.block)
      continue
    }
    // Un grupo con NOMBRE GLOBAL (de «Your resume», p. ej. un grupo empresarial) junta sus cargos aunque cada uno sea de una empresa distinta; sin nombre global, solo los de la misma empresa (mismo nombre).
    const named = (e: CV["experience"][number]) => !!e.groupId && !!e.groupName?.trim()
    const keyOf = (e: CV["experience"][number]) => (named(e) ? `g:${e.groupId}` : comparable(e.company))
    const key = keyOf(cur.e)
    let j = i
    while (j + 1 < experienceEntries.length && key && keyOf(experienceEntries[j + 1].e) === key) j++
    if (j === i) {
      experienceBlocks.push(cur.block)
      continue
    }
    if (named(cur.e)) {
      // Encabezado con la empresa global (y su descripción); cada cargo lleva su propia empresa en su línea.
      experienceBlocks.push({ kind: "entry", head: oneLine(cur.e.groupName ?? ""), lines: cur.e.groupDescription?.trim() ? [oneLine(cur.e.groupDescription)] : [], bullets: [] })
      for (let k = i; k <= j; k++) {
        const { e, block } = experienceEntries[k]
        if (block.kind !== "entry") continue
        experienceBlocks.push({ ...block, ...roleHead(`${title(e.role)} — ${clean([e.company, e.location]).join(", ")}`, range(e.startDate, e.endDate)), indent: true })
      }
      i = j
      continue
    }
    experienceBlocks.push({ kind: "entry", head: clean([cur.e.company, cur.e.location]).join(", "), lines: [], bullets: [] })
    for (let k = i; k <= j; k++) {
      const { e, block } = experienceEntries[k]
      if (block.kind !== "entry") continue
      experienceBlocks.push({ ...block, ...roleHead(title(e.role), range(e.startDate, e.endDate)), indent: true })
    }
    i = j
  }
  const eduText = comparable(cv.education.map((e) => `${e.institution} ${e.degree ?? ""} ${e.field ?? ""}`).join(" "))
  // Una certificación que ya figura en Educación (casi todas sus palabras) no se repite.
  const inEducation = (c: string) => {
    const w = comparable(c).split(" ").filter((x) => x.length > 2 && !/^\d+$/.test(x))
    return w.length > 0 && w.filter((x) => eduText.includes(x)).length / w.length >= 0.8
  }
  // Las fechas sueltas (certificaciones, premios, publicaciones) se escriben igual que las de los puestos («MM/AAAA»): un solo formato en todo el documento (ATS-E2). Sin avisos: un año solo es válido aquí.
  const looseDate = (d: string | undefined) => (d && !skip.has("dates") ? formatDate(d, lang).text : d)
  const fromCv = cv.certifications.map((c) => clean([c.name, c.issuer, looseDate(c.date)]).join(" — "))
  const certs = dd(clean([...fromCv, ...(extras?.certifications ?? [])].filter((c) => skip.has("dedupe") || !inEducation(c))).map(dashRanges))
  const volunteering = dd(clean(extras?.volunteering ?? []).map(dashRanges))
  const volunteeringCv = cv.volunteering.map((v) => ({
    kind: "entry" as const,
    head: withDate(clean([v.role, v.organization]).join(" — "), range(v.startDate, v.endDate)),
    lines: [] as string[],
    bullets: v.bullets.map(cleanBullet).filter(Boolean),
  }))
  const awards = cv.awards.map((a) => clean([a.name, a.issuer, looseDate(a.date), a.description]).join(" — "))
  const publications = cv.publications.map((p) => clean([p.title, p.publisher, looseDate(p.date), bareUrl(p.url)]).join(" — "))
  const filled = cv !== original || usedNotes.size > 0 || (extras?.certifications.length ?? 0) > 0 || (extras?.volunteering.length ?? 0) > 0
  if (filled) warn("extras-used", "Se completó con contenido de tu CV original que el análisis general no había recogido (viñetas, descripciones de empresa, certificaciones, habilidades o voluntariado).")

  // Una sola frase (Juan, 5-dic-2026): va como ÚLTIMO párrafo del resumen, sin título propio; sin resumen, bajo el título «Disponibilidad» (que sigue al lugar del resumen).
  const availability = availabilityLines(cv.availability, lang, (d) => formatDate(d, lang).text, cv.header.location)
  const availabilityInSummary = summaryParas.length > 0
  const bodies: Record<AtsSectionKey, AtsBlock[]> = {
    availability: availabilityInSummary ? [] : availability.map((text) => ({ kind: "para" as const, text })),
    summary: [...summaryParas, ...(availabilityInSummary ? availability : [])].map((text, i, all) => ({ kind: "para" as const, text, ...(i < all.length - 1 ? { gap: true } : {}) })),
    experience: experienceBlocks,
    education: edu.items.map((e) => {
      const title = clean([e.degree, e.field]).join(", ")
      return {
        kind: "entry" as const,
        boldHead: title || oneLine(e.institution),
        head: withDate(title ? `${title} — ${oneLine(e.institution)}` : oneLine(e.institution), range(e.startDate, e.endDate)),
        lines: [],
        bullets: e.details.map(cleanBullet).filter(Boolean),
      }
    }),
    certifications: certs.map((c) => ({ kind: "para" as const, text: c })),
    skills: cv.skills
      .map((g) => ({ category: g.category ? oneLine(g.category) : "", items: dd(clean(g.items)) }))
      .filter((g) => g.items.length)
      .map((g) => ({ kind: "para" as const, text: `${g.category ? `${g.category}: ` : ""}${g.items.join(", ")}`, ...(g.category ? { boldPrefix: `${g.category}:` } : {}) })),
    languages: cv.languages.length ? [{ kind: "para", text: languagesLine(cv.languages, lang) }] : [],
    projects: cv.projects.map((p) => ({
      kind: "entry" as const,
      head: clean([p.name, bareUrl(p.url)]).join(" | "),
      lines: clean([p.description, p.technologies.length ? `${ATS_LABELS[lang].technologies}: ${clean(p.technologies).join(", ")}` : undefined]),
      bullets: p.bullets.map(cleanBullet).filter(Boolean),
    })),
    volunteering: [...volunteeringCv, ...volunteering.map((v) => ({ kind: "para" as const, text: v }))],
    awards: dd(clean(awards)).map((a) => ({ kind: "para" as const, text: a })),
    publications: dd(clean(publications)).map((p) => ({ kind: "para" as const, text: p })),
  }

  const headings = ATS_HEADINGS[lang]
  const sections = ATS_ORDER.map((key) => ({ key, title: opts.headings === "upper" ? headings[key].toUpperCase() : headings[key], blocks: bodies[key] })).filter((s) => s.blocks.length)
  const contact = dd(clean([cv.header.location, cv.header.phone, cv.header.email, ...cv.header.links.map((l) => bareUrl(l.url))])).join(" | ")
  if (!contact) warn("no-contact", "El CV no trae datos de contacto (correo, teléfono o ciudad).")
  if (!cv.experience.length) warn("no-experience", "El CV no trae experiencia laboral: la sección no aparece.")
  if (summarySource === "none") warn("summary-missing", "El CV no trae resumen y no se generó uno: la sección no aparece.")

  // Título y titulares van en líneas distintas: un CV sin titulares escritos pero con «A | B | C» en el título se separa igual que lo hace el formulario.
  const split = (cv.header.taglines ?? []).length ? { headline: cv.header.headline?.trim(), taglines: cv.header.taglines ?? [] } : splitHeadline(cv.header.headline)
  const headlineTitle = split.headline ? title(split.headline) : ""
  const headlineTaglines = split.taglines.map((t) => title(t)).filter(Boolean).join(" | ")
  const headline = [headlineTitle, headlineTaglines].filter(Boolean).join(" | ")
  return { lang, langDetection: detection, name: opts.headings === "upper" ? oneLine(cv.header.fullName).toUpperCase() : oneLine(cv.header.fullName), plainName: oneLine(cv.header.fullName), headline, headlineTitle, headlineTaglines, contact, fileRole: headline || (exp.items[0] ? title(exp.items[0].role) : ""), sections, summarySource, warnings }
}

/** Las líneas bajo el nombre: el título y, aparte, los titulares. Un documento guardado antes (sin la separación) trae todo en una sola línea. */
export const headLines = (doc: Pick<AtsDoc, "headline" | "headlineTitle" | "headlineTaglines">): string[] =>
  doc.headlineTitle !== undefined ? [doc.headlineTitle, doc.headlineTaglines ?? ""].filter(Boolean) : doc.headline ? [doc.headline] : []
