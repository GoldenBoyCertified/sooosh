import { atsBadgeLabel } from "@/lib/ats/badge"

export type HubOptionId = "ats" | "validate" | "offer"
export type HubOption = { id: HubOptionId; title: string; description: string; /** lo que ya se hizo: `done` marca con ✓ */ status?: { text: string; done: boolean } }

/**
 * Las tres cosas que se pueden hacer con el CV recién subido (pantalla «¿Qué quieres hacer con tu CV?»), siempre en el mismo orden y sin una «recomendada»:
 * Juan eligió un menú de tres opciones (30-nov-2026). Cada una muestra si ya se hizo, para que la persona sepa por dónde va.
 */
export function hubOptions(state: { validated: boolean; ats: { at: string; validated?: boolean } | undefined }): HubOption[] {
  const ats = atsBadgeLabel(state.ats)
  return [
    { id: "ats", title: "Optimizar para ATS", description: "Una copia de tu CV en un formato que los filtros de selección leen sin errores, en PDF y Word.", status: { text: ats.text, done: ats.optimized } },
    { id: "validate", title: "Validar mis datos", description: "Confirma lo que leímos de tu CV para que las ofertas se comparen con tus datos.", status: { text: state.validated ? "Validado" : "Sin validar", done: state.validated } },
    { id: "offer", title: "Continuar con una oferta", description: state.validated ? "Pega una oferta y armamos tu CV para ella." : "Pega una oferta y armamos tu CV para ella. Puedes validar tus datos después." },
  ]
}
