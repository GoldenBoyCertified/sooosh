import { fold } from "@/lib/keywords/normalize"

/**
 * De lo que escribe la persona a una consulta de texto completo que entiende el idioma del cargo (Juan, 28-dic-2026). Antes «diseñador ux» exigía las dos palabras tal cual y
 * devolvía 5 de 520 ofertas relevantes; «ux designer» no encontraba «Diseñador UX»; «figma» no miraba las habilidades. Aquí:
 *  · cada palabra se amplía con sus equivalentes en español e inglés («diseñador» = «designer» = «diseño»…) y se busca también por prefijo («design» → «designers»);
 *  · las palabras se piden TODAS (Y entre grupos, O dentro de cada grupo); si con eso salen pocas, se relaja a «cualquiera» (`relaxed`);
 *  · «remoto», «híbrido» o «presencial» no son texto del título: se devuelven como modalidad para usarlas de filtro;
 *  · se quitan palabras vacías («de», «para», «empleo»).
 */
export type TextQuery = { strict: string | null; relaxed: string | null; tokens: string[]; mode?: "remoto" | "hibrido" | "presencial" }

const STOP = new Set(["de", "del", "la", "las", "el", "los", "en", "para", "con", "y", "e", "o", "u", "a", "un", "una", "of", "the", "and", "for", "in", "at", "to", "jobs", "job", "empleo", "empleos", "trabajo", "trabajos", "oferta", "ofertas", "vacante", "vacantes", "busco", "quiero", "como", "con", "sin", "por"])
const MODES: Record<string, TextQuery["mode"]> = { remoto: "remoto", remota: "remoto", remote: "remoto", teletrabajo: "remoto", hibrido: "hibrido", hibrida: "hibrido", hybrid: "hibrido", presencial: "presencial", onsite: "presencial" }

/** Clases de equivalencia (sin tildes). Un miembro con espacio es una frase («front end»). */
const CLASSES: string[][] = [
  ["disenador", "disenadora", "designer", "diseno", "design"],
  ["desarrollador", "desarrolladora", "developer", "programador", "programadora", "dev", "software engineer", "ingeniero de software"],
  ["ingeniero", "ingeniera", "engineer", "ingenieria"],
  ["analista", "analyst"],
  ["datos", "data"],
  ["gerente", "manager", "jefe"],
  ["producto", "product"],
  ["ux", "user experience", "experiencia de usuario", "experiencia del usuario"],
  ["ui", "user interface", "interfaz de usuario", "interfaz", "interfaces"],
  ["soporte", "support", "help desk", "mesa de ayuda"],
  ["seguridad", "security", "ciberseguridad", "cybersecurity", "cyber"],
  ["calidad", "quality", "qa", "pruebas", "testing", "tester"],
  ["investigacion", "research", "researcher", "investigador"],
  ["frontend", "front end", "front-end"],
  ["backend", "back end", "back-end"],
  ["fullstack", "full stack", "full-stack"],
  ["ia", "ai", "inteligencia artificial", "artificial intelligence", "machine learning", "ml"],
  ["movil", "mobile", "ios", "android"],
  ["nube", "cloud"],
  ["arquitecto", "arquitecta", "architect"],
  ["lider", "lead", "tech lead", "head"],
  ["consultor", "consultora", "consultant"],
  ["practicante", "pasante", "intern", "trainee", "becario"],
  ["senior", "sr"],
  ["junior", "jr"],
  ["ventas", "sales", "comercial"],
  ["contenido", "content"],
  ["redes", "network", "networks"],
  ["bases de datos", "database", "databases", "dba"],
]
const INDEX = new Map<string, string[]>()
for (const c of CLASSES) for (const m of c) INDEX.set(m, c)

const clean = (s: string) => fold(s).replace(/[^a-z0-9+#.\s/-]/g, " ")
const lex = (m: string): string => {
  const parts = m.split(/[\s-]+/).filter(Boolean).map((p) => p.replace(/[^a-z0-9+#.]/g, "")).filter(Boolean)
  if (!parts.length) return ""
  return parts.length > 1 ? `(${parts.map((p) => `'${p}'`).join(" <-> ")})` : `'${parts[0]}'${parts[0].length >= 4 ? ":*" : ""}`
}

export function buildTextQuery(raw: string): TextQuery {
  let mode: TextQuery["mode"]
  // «front end», «full stack», «ui/ux»: se unen o se separan antes de partir por palabras
  const text = clean(raw).replace(/\bfront[\s-]+end\b/g, "frontend").replace(/\bback[\s-]+end\b/g, "backend").replace(/\bfull[\s-]+stack\b/g, "fullstack").replace(/\b(user experience|experiencia (de|del) usuario)\b/g, "ux").replace(/\b(user interface|interfaz de usuario)\b/g, "ui").replace(/\//g, " ")
  const tokens: string[] = []
  for (const t of text.split(/\s+/).filter(Boolean)) {
    if (MODES[t]) {
      mode ??= MODES[t]
      continue
    }
    if (STOP.has(t)) continue
    tokens.push(t.replace(/^[-.]+|[-.]+$/g, ""))
  }
  const words = tokens.filter(Boolean)
  // «ux ui» / «ui ux» son lo mismo para quien busca: un solo grupo
  const groups: string[][] = []
  const used = new Set<number>()
  const uxui = words.findIndex((w) => w === "ux") >= 0 && words.findIndex((w) => w === "ui") >= 0
  words.forEach((w, i) => {
    if (used.has(i)) return
    if (uxui && (w === "ux" || w === "ui")) {
      used.add(words.indexOf("ux")); used.add(words.indexOf("ui"))
      groups.push(["ux", "ui"])
      return
    }
    groups.push([...new Set([w, ...(INDEX.get(w) ?? [])])])
  })
  const render = (g: string[]) => `(${g.map(lex).filter(Boolean).join(" | ")})`
  const parts = groups.map(render).filter((g) => g !== "()")
  if (!parts.length) return { strict: null, relaxed: null, tokens: [], mode }
  return { strict: parts.join(" & "), relaxed: parts.length > 1 ? parts.join(" | ") : null, tokens: words, mode }
}
