import { describeAvailability, readAvailability } from "@/lib/cv/availability"
import { fold } from "@/lib/keywords/normalize"
import { cvSchema, SUMMARY_MAX, type CV } from "@/lib/schemas/cv"

/**
 * Importar un CV desde JSON (Juan, 3-dic-2026). Se entiende, por orden: (1) nuestro propio formato (el de «Exportar JSON»), (2) cualquier JSON con claves reconocibles —incluido JSON Resume— leyendo
 * los nombres de campo en español e inglés, (3) si no se reconoce nada, el llamador lo manda a la IA local como texto. Todo lo que sale viene del JSON: nunca se inventa un dato; lo que no se
 * pudo ubicar se lista en `ignored` para que la persona lo vea antes de importar.
 */
export type JsonImport = { ok: true; cv: CV; source: "nuestro" | "json-resume" | "deducido"; ignored: string[] } | { ok: false; reason: "invalido" | "no-reconocido"; message: string }

type Obj = Record<string, unknown>
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object" && !Array.isArray(x)
const key = (k: string) => fold(k).replace(/[^a-z0-9]/g, "")
const str = (x: unknown, max = 500): string | undefined => {
  const v = typeof x === "string" ? x : typeof x === "number" ? String(x) : undefined
  const t = v?.replace(/\s+/g, " ").trim()
  return t ? t.slice(0, max) : undefined
}
/** El primer valor del objeto cuyo nombre de campo (sin tildes ni signos) coincide con alguno de los nombres. */
const get = (o: Obj, names: string[]): unknown => {
  const want = new Set(names)
  for (const [k, v] of Object.entries(o)) if (want.has(key(k)) && v !== null && v !== "") return v
  return undefined
}
const listOf = (x: unknown): unknown[] => (Array.isArray(x) ? x : isObj(x) ? Object.values(x) : [])
const strings = (x: unknown, max: number): string[] => {
  if (typeof x === "string") return x.split(/\r?\n|•|·/).map((s) => str(s, max)).filter((s): s is string => !!s)
  return listOf(x).flatMap((v) => (isObj(v) ? [] : [str(v, max)])).filter((s): s is string => !!s)
}

const SECTION_KEYS: Record<string, RegExp> = {
  experience: /^(exper|work|job|employ|empleo|trabajo|laboral|historial|career|trayectoria)/,
  education: /^(educ|estudi|formacion|academ|school|degree)/,
  skills: /^(skill|habilid|compet|tecnolog|stack|herramient|tools)/,
  languages: /^(lang|idioma)/,
  projects: /^(proyect|project|portfolio|portafolio)/,
  certifications: /^(certif|curso|course|licen)/,
  volunteering: /^(volunt)/,
  awards: /^(award|premio|reconoc|honor|logros?$)/,
  publications: /^(public|charla|talk|articulo|paper)/,
  availability: /^(disponib|availab)/,
  summary: /^(summary|resumen|about|sobremi|perfil|profile|objetiv|objective|bio)/,
}

function location(x: unknown): string | undefined {
  if (isObj(x)) return str([get(x, ["city", "ciudad"]), get(x, ["region", "state", "estado", "departamento"]), get(x, ["country", "pais", "countrycode"])].map((v) => str(v)).filter(Boolean).join(", "), 120)
  return str(x, 120)
}
function links(root: Obj, basics: Obj): { label: string; url: string }[] {
  const out: { label: string; url: string }[] = []
  const add = (label: string | undefined, url: string | undefined) => url && !out.some((l) => l.url === url) && out.push({ label: (label ?? "").slice(0, 60), url: url.slice(0, 300) })
  for (const o of [basics, root]) {
    for (const v of listOf(get(o, ["profiles", "links", "enlaces", "redes", "socials", "social", "urls"]))) {
      if (isObj(v)) add(str(get(v, ["network", "label", "name", "nombre", "red", "type"])), str(get(v, ["url", "link", "enlace", "href"])))
      else add(undefined, str(v))
    }
    for (const [k, v] of Object.entries(o)) if (/^(linkedin|github|website|web|sitio|portfolio|portafolio|behance|dribbble|twitter|x)$/.test(key(k)) && typeof v === "string") add(k, str(v))
  }
  return out.slice(0, 20)
}

function bulletsOf(o: Obj): string[] {
  const direct = get(o, ["bullets", "highlights", "achievements", "logros", "responsibilities", "responsabilidades", "tasks", "tareas", "funciones", "accomplishments"])
  const out = strings(direct, 400)
  if (!out.length) out.push(...strings(get(o, ["description", "descripcion", "summary", "detalle"]), 400))
  return out
}

function readExperience(items: unknown[]): CV["experience"] {
  return items.flatMap((v) => {
    if (!isObj(v)) return []
    const company = str(get(v, ["company", "employer", "empresa", "organization", "organizacion", "companyname", "name", "compania"]), 120)
    const role = str(get(v, ["role", "position", "title", "cargo", "puesto", "jobtitle", "rol"]), 120)
    if (!company || !role) return []
    const dates = get(v, ["dates", "fechas", "periodo", "period"])
    // Con viñetas escritas aparte, «description» es la descripción de la empresa; sin ellas, es lo que se leía como viñetas (JSON de otras herramientas).
    const direct = strings(get(v, ["bullets", "highlights", "achievements", "logros", "responsibilities", "responsabilidades", "tasks", "tareas", "funciones", "accomplishments"]), 400)
    const description = direct.length ? str(get(v, ["description", "descripcion", "summary", "detalle"]), 1000) : undefined
    return [{ company, role, description, location: location(get(v, ["location", "ubicacion", "ciudad", "city"])), startDate: str(get(v, ["startdate", "start", "from", "desde", "inicio", "fechainicio", "begin"]), 40) ?? str(dates, 40) ?? "", endDate: str(get(v, ["enddate", "end", "to", "hasta", "fin", "fechafin", "until"]), 40), bullets: bulletsOf(v) }]
  })
}
function readEducation(items: unknown[]): CV["education"] {
  return items.flatMap((v) => {
    if (typeof v === "string" && str(v)) return [{ institution: str(v, 160)!, details: [] as string[] }]
    if (!isObj(v)) return []
    const institution = str(get(v, ["institution", "school", "university", "universidad", "institucion", "center", "centro", "college", "name"]), 160)
    if (!institution) return []
    return [{ institution, degree: str(get(v, ["degree", "studytype", "titulo", "carrera", "program", "programa"]), 160), field: str(get(v, ["field", "area", "major", "especialidad"]), 160), startDate: str(get(v, ["startdate", "start", "from", "desde", "inicio"]), 40), endDate: str(get(v, ["enddate", "end", "to", "hasta", "fin", "graduation", "graduacion"]), 40), details: strings(get(v, ["details", "detalles", "notes", "notas", "courses"]), 300) }]
  })
}
function readSkills(x: unknown): CV["skills"] {
  if (isObj(x)) {
    const groups = Object.entries(x).flatMap(([cat, v]) => {
      const items = strings(v, 60)
      return items.length ? [{ category: cat.slice(0, 80), items }] : []
    })
    if (groups.length) return groups
  }
  const arr = listOf(x)
  const plain = arr.flatMap((v) => (isObj(v) ? [] : [str(v, 60)])).filter((s): s is string => !!s)
  const groups = arr.flatMap((v) => {
    if (!isObj(v)) return []
    const items = strings(get(v, ["keywords", "items", "skills", "habilidades", "list", "tags"]), 60)
    const category = str(get(v, ["name", "category", "categoria", "group", "grupo", "title"]), 80)
    if (items.length) return [{ category, items }]
    return category ? [{ category: undefined, items: [category.slice(0, 60)] }] : []
  })
  return [...(plain.length ? [{ category: undefined, items: plain }] : []), ...groups]
}
function readLanguages(items: unknown[]): CV["languages"] {
  return items.flatMap((v) => {
    if (typeof v === "string") {
      const m = v.match(/^\s*([^(:\-–—]+?)\s*(?:[(:\-–—]\s*([^)]+?)\)?)?\s*$/)
      return m && str(m[1], 60) ? [{ name: str(m[1], 60)!, level: str(m[2], 60) }] : []
    }
    if (!isObj(v)) return []
    const name = str(get(v, ["name", "language", "idioma", "lengua"]), 60)
    return name ? [{ name, level: str(get(v, ["level", "fluency", "nivel", "proficiency"]), 60) }] : []
  })
}
const named = <T,>(items: unknown[], build: (o: Obj) => T | undefined): T[] => items.flatMap((v) => (isObj(v) ? [build(v)].filter((x): x is T => !!x) : []))

/** Lee un JSON (texto) y lo convierte en un CV. Nunca lanza: devuelve el motivo si no se pudo. */
export function readCvJson(text: string): JsonImport {
  let root: unknown
  try {
    root = JSON.parse(text)
  } catch {
    return { ok: false, reason: "invalido", message: "El archivo no es un JSON válido." }
  }
  if (!isObj(root)) return { ok: false, reason: "no-reconocido", message: "El JSON debe ser un objeto con los datos del CV." }

  // (1) Nuestro formato, en la raíz o dentro de una clave contenedora.
  for (const cand of [root, ...["cv", "resume", "profile", "data", "perfil"].map((k) => get(root, [k]))]) {
    const own = cvSchema.safeParse(cand)
    if (own.success && own.data.header.fullName.trim() && isObj(cand) && isObj(cand.header)) return { ok: true, cv: own.data, source: "nuestro", ignored: [] }
  }

  // (2) Claves reconocibles (español e inglés; incluye JSON Resume).
  const base = isObj(get(root, ["cv", "resume", "data", "perfil"])) ? (get(root, ["cv", "resume", "data", "perfil"]) as Obj) : root
  const basics = isObj(get(base, ["basics", "header", "personal", "datospersonales", "contact", "contacto"])) ? (get(base, ["basics", "header", "personal", "datospersonales", "contact", "contacto"]) as Obj) : base
  const used = new Set<string>()
  const take = (re: RegExp): unknown => {
    for (const [k, v] of Object.entries(base)) if (re.test(key(k)) && !used.has(k) && v !== null) return (used.add(k), v)
    return undefined
  }
  const fullName = str(get(basics, ["fullname", "name", "nombre", "nombrecompleto"]), 120) ?? str([get(basics, ["firstname", "nombres", "givenname"]), get(basics, ["lastname", "apellidos", "surname", "familyname"])].map((x) => str(x)).filter(Boolean).join(" "), 120)
  const experience = readExperience(listOf(take(SECTION_KEYS.experience)))
  if (!fullName && !experience.length) return { ok: false, reason: "no-reconocido", message: "No reconocimos datos de un CV en ese JSON." }

  const headlineRaw = str(get(basics, ["headline", "label", "title", "titulo", "titularprofesional", "puesto", "cargo", "position", "profesion", "profession"]), 160)
  const cv: CV = {
    header: {
      fullName: fullName ?? "",
      headline: headlineRaw,
      taglines: strings(get(basics, ["taglines", "titulares"]), 80).slice(0, 8),
      email: str(get(basics, ["email", "correo", "mail", "emailaddress"]), 120),
      phone: str(get(basics, ["phone", "telefono", "celular", "mobile", "tel", "whatsapp"]), 40),
      location: location(get(basics, ["location", "ubicacion", "ciudad", "city", "direccion", "address"])),
      links: links(base, basics),
    },
    summary: str(take(SECTION_KEYS.summary) ?? get(basics, ["summary", "resumen", "about", "perfil", "bio"]), SUMMARY_MAX),
    experience,
    education: readEducation(listOf(take(SECTION_KEYS.education))),
    skills: readSkills(take(SECTION_KEYS.skills)),
    languages: readLanguages(listOf(take(SECTION_KEYS.languages))),
    projects: named(listOf(take(SECTION_KEYS.projects)), (o) => {
      const name = str(get(o, ["name", "nombre", "title", "titulo"]), 120)
      return name ? { name, description: str(get(o, ["description", "descripcion", "summary"]), 600), url: str(get(o, ["url", "link", "enlace"]), 300), technologies: strings(get(o, ["technologies", "tecnologias", "stack", "keywords", "tools"]), 60), bullets: strings(get(o, ["bullets", "highlights", "logros"]), 400) } : undefined
    }),
    certifications: named(listOf(take(SECTION_KEYS.certifications)), (o) => {
      const name = str(get(o, ["name", "nombre", "title", "titulo", "course", "curso"]), 200)
      return name ? { name, issuer: str(get(o, ["issuer", "emisor", "entidad", "institution", "institucion", "organization"]), 160), date: str(get(o, ["date", "fecha", "year", "anio", "ano"]), 40), url: str(get(o, ["url", "link", "enlace"]), 300) } : undefined
    }),
    volunteering: named(listOf(take(SECTION_KEYS.volunteering)), (o) => {
      const organization = str(get(o, ["organization", "organizacion", "name", "nombre", "entidad"]), 160)
      return organization ? { organization, role: str(get(o, ["role", "position", "cargo", "rol"]), 120), startDate: str(get(o, ["startdate", "start", "desde"]), 40), endDate: str(get(o, ["enddate", "end", "hasta"]), 40), bullets: bulletsOf(o) } : undefined
    }),
    awards: named(listOf(take(SECTION_KEYS.awards)), (o) => {
      const name = str(get(o, ["name", "nombre", "title", "titulo", "award", "premio"]), 200)
      return name ? { name, issuer: str(get(o, ["issuer", "awarder", "emisor", "entidad"]), 160), date: str(get(o, ["date", "fecha"]), 40), description: str(get(o, ["description", "descripcion", "summary"]), 400) } : undefined
    }),
    availability: readAvailability(take(SECTION_KEYS.availability)),
    publications: named(listOf(take(SECTION_KEYS.publications)), (o) => {
      const title = str(get(o, ["title", "titulo", "name", "nombre"]), 200)
      return title ? { title, publisher: str(get(o, ["publisher", "editorial", "medio", "venue"]), 160), date: str(get(o, ["date", "fecha", "releasedate"]), 40), url: str(get(o, ["url", "link", "enlace"]), 300) } : undefined
    }),
  }
  const parsed = cvSchema.safeParse(cv)
  if (!parsed.success) return { ok: false, reason: "no-reconocido", message: "Los datos de ese JSON no encajan con un CV." }
  const consumed = new Set(["basics", "header", "personal", "datospersonales", "contact", "contacto", "cv", "resume", "data", "perfil", "linkedin", "github", "website", "web", "sitio", "portfolio", "portafolio", "behance", "dribbble", "twitter", "x", "profiles", "links", "enlaces", "redes", "social", "socials", "urls", "meta", "schema", "$schema", "version"])
  const header = new Set("fullname name nombre nombrecompleto firstname nombres givenname lastname apellidos surname familyname headline label title titulo titularprofesional puesto cargo position profesion profession taglines titulares email correo mail emailaddress phone telefono celular mobile tel whatsapp location ubicacion ciudad city direccion address".split(" "))
  const ignored = Object.keys(base).filter((k) => !used.has(k) && !consumed.has(key(k)) && !header.has(key(k)) && base[k] !== null && base[k] !== "" && !(Array.isArray(base[k]) && !(base[k] as unknown[]).length))
  const source = isObj(root.basics) && Array.isArray(root.work ?? root.education ?? root.skills) ? "json-resume" : "deducido"
  return { ok: true, cv: parsed.data, source, ignored }
}

/** Una línea por sección con lo que trae el CV importado (para mostrárselo a la persona antes de reemplazar). */
export function summarizeCv(cv: CV): string[] {
  const n = (c: number, one: string, many: string) => `${c} ${c === 1 ? one : many}`
  return [
    cv.header.fullName && `Nombre: ${cv.header.fullName}`,
    cv.summary && "Resumen profesional",
    cv.experience.length && `Experiencia: ${n(cv.experience.length, "puesto", "puestos")}`,
    cv.education.length && `Educación: ${n(cv.education.length, "estudio", "estudios")}`,
    cv.skills.length && `Habilidades: ${n(cv.skills.reduce((s, g) => s + g.items.length, 0), "habilidad", "habilidades")}`,
    cv.languages.length && `Idiomas: ${cv.languages.length}`,
    cv.projects.length && `Proyectos: ${cv.projects.length}`,
    cv.certifications.length && `Certificaciones: ${cv.certifications.length}`,
    cv.volunteering.length && `Voluntariado: ${cv.volunteering.length}`,
    cv.awards.length && `Premios: ${cv.awards.length}`,
    cv.publications.length && `Publicaciones: ${cv.publications.length}`,
    describeAvailability(cv.availability) && `Disponibilidad: ${describeAvailability(cv.availability)}`,
  ].filter((x): x is string => typeof x === "string" && !!x)
}
