import { fold } from "@/lib/keywords/normalize"
import { boardUrl } from "./directory"
import { detectBoard, type Detected } from "./detect"
import type { Ats } from "./companies"

/** Plataformas donde el nombre del tablero suele ser el de la empresa. */
const GUESSABLE: Ats[] = ["greenhouse", "lever", "ashby", "workable", "recruitee", "teamtailor", "breezy"]

/** Nombres de tablero posibles para una empresa: «Mercado Libre S.A.S.» → `mercadolibre`, `mercado-libre`. */
export function slugsFor(company: string): string[] {
  const words = fold(company)
    .replace(/\b(s\.?\s?a\.?\s?s|s\.?\s?a|ltda|inc|llc|corp|group|colombia)\b\.?/g, " ")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  return [...new Set([words.join(""), words.join("-")])].filter((s) => s.length >= 3 && s.length <= 40)
}

/**
 * «Radar»: con el nombre de una empresa, busca su página pública de vacantes en las plataformas conocidas. Es una SUGERENCIA (otra empresa puede
 * tener el mismo nombre): se muestra con ejemplos de cargos y la persona decide si la sigue. Devuelve la de más vacantes del sector.
 */
export async function findCompanyBoard(company: string, detect: typeof detectBoard = detectBoard): Promise<(Detected & { url: string }) | null> {
  const urls = slugsFor(company).flatMap((s) => GUESSABLE.map((a) => boardUrl(a, s)).filter((u): u is string => !!u))
  const found = await Promise.all(urls.map((u) => detect(u).catch(() => null)))
  const best = found.filter((f): f is Detected => !!f && f.sector > 0).sort((a, b) => b.sector - a.sector)[0]
  return best ? { ...best, name: company, url: boardUrl(best.ats, best.token)! } : null
}
