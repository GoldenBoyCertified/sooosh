import { slug } from "@/lib/pdf/filename"
import type { AtsDoc } from "./model"

/** Largo máximo del nombre SIN la extensión (Juan, 30-nov-2026: 54 caracteres en la tarjeta del CV eran demasiados). */
export const MAX_FILE_BASE = 36
/** Palabras de nivel que no identifican el cargo y se quitan del principio («Semi-Senior-Product-Designer» → «Product-Designer»). */
/** Palabras de enlace: un nombre no debe terminar en ellas («Analista-de» → «Analista»). */
const LINKS = new Set(["de", "del", "la", "el", "los", "las", "y", "e", "en", "para", "of", "and", "the", "for"])
const SENIORITY = new Set(["semi", "senior", "sr", "ssr", "jr", "junior", "lead", "principal", "staff"])

/**
 * `Nombre-Apellido-Cargo.pdf` (regla ATS-F7): sin tildes, espacios ni símbolos, y corto (hasta `MAX_FILE_BASE` caracteres sin la extensión): del cargo se quitan las palabras de nivel del principio y
 * entran las palabras COMPLETAS que quepan (nunca se corta una palabra por la mitad). Sin cargo (o si el nombre ya ocupa todo), solo el nombre.
 */
export function atsFileName(doc: Pick<AtsDoc, "name" | "plainName" | "fileRole">, ext: "pdf" | "docx"): string {
  const name = slug(doc.plainName ?? doc.name)
  const words = slug(doc.fileRole).split("-").filter(Boolean)
  while (words.length > 1 && SENIORITY.has(words[0].toLowerCase())) words.shift()
  const room = MAX_FILE_BASE - name.length - 1
  let role = ""
  for (const w of words) {
    const next = role ? `${role}-${w}` : w
    if (next.length > room) break
    role = next
  }
  const kept = role.split("-").filter(Boolean)
  while (kept.length > 0 && LINKS.has(kept[kept.length - 1].toLowerCase())) kept.pop()
  role = kept.join("-")
  return `${[name, role].filter(Boolean).join("-") || "CV"}.${ext}`
}
