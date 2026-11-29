/**
 * ¿La oferta está escrita en portugués? (decisión de Juan, 29-nov-2026: no queremos ofertas en portugués).
 * No se puede usar `detectLanguage` (lib/cv/diagnosis): lo comprobamos en producción y marca el portugués como «es» (144 ofertas) o «en» (368), nunca «otro».
 * Señal propia y barata: el portugués escribe «ã» y «õ» (el español y el inglés no) y además usa palabras que el español no tiene. Hacen falta las dos cosas
 * para no confundir una oferta en inglés que solo nombra «São Paulo» o «João».
 */
const NASAL = /[ãõ]/g
const MARKERS = /\b(não|você|vocês|também|nosso|nossa|nossos|vagas?|experiência|conhecimentos?|desejável|obrigatório|diferencial|empresa|trabalhar)\b|ção\b|ções\b/gi

export function looksPortuguese(text: string): boolean {
  const t = text.normalize("NFC")
  if ((t.match(NASAL)?.length ?? 0) < 4) return false
  if (t.includes("ñ")) return false
  return (t.match(MARKERS)?.length ?? 0) >= 2
}
