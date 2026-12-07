/**
 * ¿Dónde está el formulario de postulación dentro de la página? Una página trae también un buscador, un boletín, un aviso de empleo…
 * Se elige el `<form>` con más campos (al menos 3); si no hay (Ashby arma el formulario con `div`), se usa el documento entero.
 */
import { collectFields } from "./fields"

export function pickRoot(doc: Document): ParentNode {
  let best: Element | null = null
  let bestN = 0
  for (const form of Array.from(doc.querySelectorAll("form"))) {
    const n = collectFields(form).length
    if (n > bestN) {
      best = form
      bestN = n
    }
  }
  return best && bestN >= 3 ? best : doc
}
