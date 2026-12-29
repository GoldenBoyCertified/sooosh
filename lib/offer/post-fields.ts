import { detectWorkMode } from "@/lib/jobs/draft"
import { detectGeo } from "@/lib/jobs/geo"
import { detectSalary, type Salary } from "@/lib/jobs/salary"
import { extractDescription } from "@/lib/offer/description"
import { splitSections, yearsInText } from "@/lib/sources/sections"
import { readPost } from "./post"
import { normalizePostText } from "./post-text"

/**
 * TODAS las partes de una publicación de LinkedIn que anuncia una vacante, con reglas y sin IA (Juan, 28-dic-2026): cargo, empresa, país, modalidad, sueldo, años de experiencia,
 * requisitos, funciones, deseables, descripción y cómo contactar. Lo que no está escrito en la publicación queda vacío: nada se inventa. Es lo que mide `tests/post-bench.test.ts`.
 */
export type PostFields = {
  title: string
  company?: string
  countries: string[]
  workMode?: string
  salary?: Salary
  years?: { min?: number; max?: number }
  requirements: string[]
  responsibilities: string[]
  niceToHave: string[]
  description: string[]
  contact?: string
}

const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/

export function readPostFields(raw: string): PostFields | null {
  const text = normalizePostText(raw)
  const post = readPost(text)
  if (!post) return null
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean)
  const sec = splitSections(lines)
  return {
    title: post.title,
    company: post.company,
    countries: detectGeo(text).countries,
    workMode: detectWorkMode(text),
    salary: detectSalary(text) ?? undefined,
    years: yearsInText(sec.requirements, lines),
    requirements: sec.requirements,
    responsibilities: sec.responsibilities,
    niceToHave: sec.niceToHave,
    description: extractDescription(text, sec, { hasTitle: false }).slice(0, 3),
    contact: text.match(EMAIL)?.[0],
  }
}
