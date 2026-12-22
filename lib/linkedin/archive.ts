import { alertJobUrl, alertPostUrl } from "@/lib/linkedin/urls"

export const IMPORT_MAX = 200

/**
 * Enlaces de LinkedIn dentro del texto de un archivo de «Obtener una copia de tus datos» (los .csv de ofertas y publicaciones guardadas). No depende de los nombres de las
 * columnas (LinkedIn los cambia): busca las direcciones de ofertas y publicaciones, las reduce a su forma corta y quita las repetidas. Orden de aparición, con tope.
 */
export function linksFromArchive(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(/https?:\/\/[^\s,"'<>)\]]+/gi)) {
    const url = alertJobUrl(m[0]) ?? alertPostUrl(m[0])
    if (url && !out.includes(url)) out.push(url)
    if (out.length >= IMPORT_MAX) break
  }
  return out
}
