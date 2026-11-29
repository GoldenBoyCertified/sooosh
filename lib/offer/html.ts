import { dropHiddenHtml, stripInvisible } from "./integrity"

/** Entidades con nombre de Latin-1 (U+00A0–U+00FF, en orden de código): cubre español, portugués, francés, italiano y alemán. `nbsp` sigue siendo un espacio normal. */
const LATIN1 =
  "nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest " +
  "Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig " +
  "agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml"
const LATIN1_ENTITIES: Record<string, string> = Object.fromEntries(LATIN1.split(" ").map((n, i) => [n, n === "nbsp" ? " " : n === "shy" ? "" : String.fromCodePoint(160 + i)]))

const ENTITIES: Record<string, string> = {
  ...LATIN1_ENTITIES,
  euro: "€", trade: "™", sbquo: "‚", bdquo: "„", dagger: "†", permil: "‰", lsaquo: "‹", rsaquo: "›", oelig: "œ", OElig: "Œ", zwnj: "", zwj: "", ensp: " ", emsp: " ", thinsp: " ",
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…",
  bull: "•", middot: "·", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ", uuml: "ü", iexcl: "¡", iquest: "¿",
  laquo: "«", raquo: "»", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”",
}

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+\d*);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      try {
        return String.fromCodePoint(code)
      } catch {
        return ""
      }
    }
    return ENTITIES[e] ?? m
  })
}

const BLOCK = "p|div|section|article|main|h[1-6]|ul|ol|table|tr|blockquote|pre|dl|dt|dd|fieldset"

function tidy(s: string): string {
  return stripInvisible(decodeEntities(s))
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Fragmento HTML → texto plano con saltos de línea y viñetas. */
export function fragmentToText(html: string): string {
  return tidy(
    html
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(new RegExp(`</?(?:${BLOCK})[^>]*>`, "gi"), "\n")
      .replace(/<[^>]+>/g, " "),
  )
}

function stripNoise(html: string): string {
  return dropHiddenHtml(html)
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|svg|template|iframe|nav|footer|header|aside|form|button|select)\b[\s\S]*?<\/\1>/gi, "")
}

/** Datos estructurados que algunas páginas publican junto a la oferta (schema.org/JobPosting). Todos opcionales y tal como vienen. */
export type JobLd = {
  /** «Bogotá, Cundinamarca, CO» (localidad, región, país de `jobLocation`) */
  location?: string
  /** `jobLocationType: TELECOMMUTE` = 100 % remoto */
  remote?: boolean
  /** países desde los que se puede postular (`applicantLocationRequirements`) */
  applicantCountries?: string[]
  employmentType?: string
  datePosted?: string
  validThrough?: string
  /** `baseSalary` de schema.org: moneda explícita, rango y período */
  salary?: { min?: number; max?: number; currency: string; period: "mes" | "año" | "hora" }
}

const asArray = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v])
const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.trim() : undefined)

function jobLdMeta(o: Record<string, unknown>): JobLd {
  const places = asArray(o.jobLocation as Record<string, unknown> | Record<string, unknown>[] | undefined)
  const where = places
    .map((p) => {
      const a = (p?.address ?? {}) as Record<string, unknown>
      const country = typeof a.addressCountry === "object" && a.addressCountry ? str((a.addressCountry as Record<string, unknown>).name) : str(a.addressCountry)
      return [str(a.addressLocality), str(a.addressRegion), country].filter(Boolean).join(", ")
    })
    .filter(Boolean)
  const countries = asArray(o.applicantLocationRequirements as Record<string, unknown> | Record<string, unknown>[] | undefined)
    .map((c) => str(c?.name))
    .filter((c): c is string => !!c)
  const type = asArray(o.employmentType as string | string[] | undefined).map(str).filter(Boolean).join(", ")
  const bs = o.baseSalary as { currency?: unknown; value?: Record<string, unknown> } | undefined
  const unit = str(bs?.value?.unitText)?.toUpperCase()
  const num = (v: unknown) => (typeof v === "number" && v > 0 ? v : undefined)
  const sMin = num(bs?.value?.minValue) ?? num(bs?.value?.value)
  const sMax = num(bs?.value?.maxValue)
  const salary = str(bs?.currency) && (sMin || sMax) ? { min: sMin, max: sMax, currency: str(bs?.currency)!.toUpperCase(), period: unit === "YEAR" ? ("año" as const) : unit === "HOUR" ? ("hora" as const) : ("mes" as const) } : undefined
  return {
    salary,
    location: where[0],
    remote: str(o.jobLocationType)?.toUpperCase() === "TELECOMMUTE" ? true : undefined,
    applicantCountries: countries.length ? countries : undefined,
    employmentType: type || undefined,
    datePosted: str(o.datePosted),
    validThrough: str(o.validThrough),
  }
}

/**
 * Datos estructurados de una PUBLICACIÓN de LinkedIn (schema.org/SocialMediaPosting): quién la publica y cuándo. Si la publica una página de empresa
 * (`author: Organization`) ese nombre es la empresa que ofrece el puesto; si la publica una persona, solo se sabe quién la publicó (no la empresa).
 * Los autores de los comentarios que trae la misma página NO se leen: solo el autor de la publicación.
 */
export function socialPostingFromJsonLd(html: string): { company?: string; postedBy?: string; datePublished?: string } | null {
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  for (const m of html.matchAll(re)) {
    let data: unknown
    try {
      data = JSON.parse(m[1])
    } catch {
      continue
    }
    const stack: unknown[] = [data]
    while (stack.length) {
      const n = stack.pop()
      if (Array.isArray(n)) stack.push(...n)
      else if (n && typeof n === "object") {
        const o = n as Record<string, unknown>
        const type = o["@type"]
        if (type === "SocialMediaPosting" || (Array.isArray(type) && type.includes("SocialMediaPosting"))) {
          const a = o.author as { "@type"?: unknown; name?: unknown } | undefined
          const name = str(a?.name)
          const isOrg = a?.["@type"] === "Organization"
          return { company: isOrg ? name : undefined, postedBy: !isOrg ? name : undefined, datePublished: str(o.datePublished) }
        }
        if (o["@graph"]) stack.push(o["@graph"])
      }
    }
  }
  return null
}

export function jobPostingFromJsonLd(html: string): { title?: string; company?: string; description: string; ld: JobLd } | null {
  const re = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  for (const m of html.matchAll(re)) {
    let data: unknown
    try {
      data = JSON.parse(m[1])
    } catch {
      continue
    }
    const stack: unknown[] = [data]
    while (stack.length) {
      const n = stack.pop()
      if (Array.isArray(n)) stack.push(...n)
      else if (n && typeof n === "object") {
        const o = n as Record<string, unknown>
        const type = o["@type"]
        if ((type === "JobPosting" || (Array.isArray(type) && type.includes("JobPosting"))) && typeof o.description === "string") {
          const org = o.hiringOrganization as { name?: unknown } | undefined
          return {
            title: typeof o.title === "string" ? o.title : undefined,
            company: typeof org?.name === "string" ? org.name : undefined,
            description: o.description,
            ld: jobLdMeta(o),
          }
        }
        if (o["@graph"]) stack.push(o["@graph"])
      }
    }
  }
  return null
}

/**
 * Microdatos `schema.org/JobPosting` (atributos `itemprop`): el formato de los sitios de carreras alojados de SuccessFactors (Terpel…), que no traen JSON-LD. Devuelve la
 * misma forma que `jobPostingFromJsonLd`. Fechas como «Sat Nov 14 08:00:00 UTC 2026» se pasan a AAAA-MM-DD.
 */
export function jobPostingFromMicrodata(html: string): { title?: string; company?: string; description: string; ld: JobLd } | null {
  const start = html.search(/itemtype=["']https?:\/\/schema\.org\/JobPosting["']/i)
  if (start < 0) return null
  const block = html.slice(start)
  const meta = (prop: string) => block.match(new RegExp(`<meta[^>]+itemprop=["']${prop}["'][^>]*content=["']([^"']*)["']`, "i"))?.[1]?.trim() || undefined
  const text = (prop: string) => {
    const m = block.match(new RegExp(`<(\\w+)[^>]+itemprop=["']${prop}["'][^>]*>([\\s\\S]*?)</\\1>`, "i"))
    return m ? decodeEntities(m[2].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() || undefined : undefined
  }
  // La descripción trae etiquetas anidadas del mismo tipo: se corta contando la profundidad.
  let description = ""
  const open = block.match(/<(\w+)[^>]+itemprop=["']description["'][^>]*>/i)
  if (open && open.index !== undefined) {
    const tag = open[1].toLowerCase()
    const re = new RegExp(`<(/?)${tag}\\b[^>]*>`, "gi")
    re.lastIndex = open.index + open[0].length
    let depth = 1
    let end = -1
    for (let t = re.exec(block); t; t = re.exec(block)) {
      depth += t[1] ? -1 : t[0].endsWith("/>") ? 0 : 1
      if (depth === 0) {
        end = t.index
        break
      }
    }
    if (end > 0) description = block.slice(open.index + open[0].length, end)
  }
  const title = meta("title") ?? text("title")
  if (!title || !description.trim()) return null
  const iso = (v: string | undefined) => {
    if (!v) return undefined
    if (/^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10)
    const d = new Date(v)
    return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10)
  }
  const place = [meta("addressLocality"), meta("addressRegion"), meta("addressCountry")].filter(Boolean).join(", ")
  return {
    title,
    company: meta("hiringOrganization") ?? text("name"),
    description,
    ld: { location: place || undefined, employmentType: meta("employmentType"), datePosted: iso(meta("datePosted")), validThrough: iso(meta("validThrough")) },
  }
}

/** Datos estructurados de una oferta, del JSON-LD o, si no hay, de los microdatos. */
export const jobPostingFromPage = (html: string) => jobPostingFromJsonLd(html) ?? jobPostingFromMicrodata(html)

/** Extrae el texto principal de una página de oferta. Sin servicios externos. */
export function htmlToText(html: string): string {
  const job = jobPostingFromPage(html)
  if (job) {
    const body = fragmentToText(decodeEntities(job.description))
    if (body.length >= 200) {
      return [job.title, job.company, "", body].filter((x) => x !== undefined).join("\n").trim()
    }
  }

  const clean = stripNoise(html)
  const pick = (tag: string) => {
    const found = [...clean.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "gi"))].map((m) => m[1])
    return found.sort((a, b) => b.length - a.length)[0]
  }
  const body = pick("main") ?? pick("article") ?? pick("body") ?? clean
  const title = clean.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]
  const text = fragmentToText(body)
  return text.length < 200 && title ? tidy(`${title}\n\n${text}`) : text
}
