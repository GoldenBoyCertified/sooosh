/**
 * Los sistemas de selección (ATS) que reconocemos por la dirección, en UN solo sitio (Juan, 21-dic-2026: «deberíamos crear una lógica que detecte todos estos tipos de enlaces»).
 * Los que sabemos leer tienen su lector en `adapters/` y su entrada en `companies.ts`; los demás se RECONOCEN para decirle a la persona qué sistema es y por qué no se puede leer,
 * en vez de un genérico «no se reconoce». Para sumar uno: una fila aquí; si además se puede leer, su adaptador, su migración (`source_companies_ats_check`) y su entrada en `companies.ts`.
 */
export type Platform = { id: string; name: string; hosts: RegExp; /** `readable`: la app sabe leerlo; `blocked`: protege la lectura automática; `closed`: sin API pública sin clave */ status: "readable" | "blocked" | "closed" }

export const PLATFORMS: Platform[] = [
  { id: "workday", name: "Workday", hosts: /(^|\.)myworkdayjobs\.com$/, status: "readable" },
  { id: "gem", name: "Gem", hosts: /(^|\.)(jobs\.gem\.com|api\.gem\.com)$/, status: "readable" },
  { id: "rippling", name: "Rippling", hosts: /(^|\.)ats\.rippling\.com$/, status: "blocked" },
  { id: "icims", name: "iCIMS", hosts: /(^|\.)icims\.com$/, status: "closed" },
  { id: "jobvite", name: "Jobvite", hosts: /(^|\.)jobvite\.com$/, status: "closed" },
  { id: "taleo", name: "Oracle Taleo", hosts: /(^|\.)taleo\.net$/, status: "closed" },
  { id: "oracle", name: "Oracle Recruiting", hosts: /\.oraclecloud\.com$/, status: "closed" },
  { id: "successfactors", name: "SAP SuccessFactors", hosts: /(^|\.)(successfactors\.(com|eu)|sapsf\.(com|eu))$/, status: "closed" },
  { id: "ukg", name: "UKG", hosts: /(^|\.)(ultipro\.com|ukg\.com|recruiting\.ultipro\.com)$/, status: "closed" },
  { id: "dayforce", name: "Dayforce", hosts: /(^|\.)dayforcehcm\.com$/, status: "closed" },
  { id: "paylocity", name: "Paylocity", hosts: /(^|\.)recruiting\.paylocity\.com$/, status: "closed" },
  { id: "jazzhr", name: "JazzHR", hosts: /(^|\.)applytojob\.com$/, status: "closed" },
  { id: "pinpoint", name: "Pinpoint", hosts: /(^|\.)pinpointhq\.com$/, status: "closed" },
  { id: "comeet", name: "Comeet", hosts: /(^|\.)comeet\.(co|com)$/, status: "closed" },
  { id: "join", name: "JOIN", hosts: /(^|\.)join\.com$/, status: "closed" },
  { id: "hirebridge", name: "Hirebridge", hosts: /(^|\.)hirebridge\.com$/, status: "closed" },
]

export function platformOf(raw: string): Platform | null {
  try {
    const host = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).hostname.toLowerCase()
    return PLATFORMS.find((p) => p.hosts.test(host)) ?? null
  } catch {
    return null
  }
}

/** Qué decirle a la persona cuando reconocimos el sistema pero no hay un tablero que leer. */
export function platformMessage(p: Platform): string {
  const once = "Pega el enlace de cada oferta para agregarlas una a una."
  if (p.status === "blocked") return `Reconocimos ${p.name}, pero protege su tablero contra la lectura automática y la app no la salta. ${once}`
  if (p.status === "closed") return `Reconocimos ${p.name}, pero todavía no sabemos leer sus tableros (no ofrece una API pública sin clave). ${once}`
  return `Reconocimos ${p.name}, pero no pudimos leer ese tablero. Revisa la dirección. ${once}`
}
