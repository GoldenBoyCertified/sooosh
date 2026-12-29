/**
 * La frase que acompaña al título en la tarjeta (Juan, 28-dic-2026): máximo dos líneas de lo que la oferta DICE del puesto. Es texto literal de la oferta, nunca resumido por un modelo:
 * el primer párrafo que habla del puesto (no una ficha «Cargo: …», ni un saludo, ni la presentación de la empresa), o, si no hay descripción, la primera función o requisito.
 */
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu
const META = /^(?:cargo|puesto|location|ubicaci[oó]n|lugar|empresa|company|salario|salary|sueldo|jornada|contrato|modalidad|fecha|c[oó]digo|ref(?:erencia)?|id)\s*:/i
const GREETING = /^(?:¡?hola|hello|hi\b|bienvenid|¿?(?:te gusta|buscas|quieres|est[aá]s listo|are you)|¡?[uú]nete|join us|about (?:us|the company)|sobre nosotros|qui[eé]nes somos|who we are|somos\b|we are\b|we're\b|en [A-ZÁÉÍÓÚ][\w&. ]{1,30} (?:somos|buscamos|estamos|creemos))/i
const MAX = 200

const tidy = (s: string) => s.replace(EMOJI, "").replace(/^[\s•·\-–*#>]+/, "").replace(/\s+/g, " ").trim()

/** corta en el final de una oración si cabe; si no, en una palabra y con «…» */
function clip(s: string): string {
  if (s.length <= MAX) return s
  const cut = s.slice(0, MAX)
  const sentence = cut.match(/^(.{60,}[.!?])\s/)
  if (sentence) return sentence[1]
  return cut.replace(/\s+\S*$/, "").replace(/[,;:\s]+$/, "") + "…"
}

export function cardSummary(offer: { responsibilities?: string[]; requirements?: string[] } | null | undefined, description?: string[]): string | undefined {
  const paras = (description ?? []).map(tidy).filter((p) => p.length >= 50 && !META.test(p))
  const role = paras.find((p) => !GREETING.test(p))
  if (role) return clip(role)
  const first = [...(offer?.responsibilities ?? []), ...(offer?.requirements ?? [])].map(tidy).find((p) => p.length >= 40)
  if (first) return clip(first)
  return paras[0] ? clip(paras[0]) : undefined
}
