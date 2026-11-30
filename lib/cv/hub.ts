
export type HubOptionId = "ats" | "validate" | "offer"
export type HubOption = { id: HubOptionId; title: string; description: string; /** lo que ya se hizo: `done` marca con ✓ */ status?: { text: string; done: boolean } }

/**
 * Las tres cosas que se pueden hacer con el CV recién subido (pantalla «¿Qué quieres hacer con tu CV?»), siempre en el mismo orden y sin una «recomendada»:
 * Juan eligió un menú de tres opciones (30-nov-2026). Cada una muestra si ya se hizo, para que la persona sepa por dónde va.
 */
export function hubOptions(state: { validated: boolean; ats: { at: string; validated?: boolean } | undefined }): HubOption[] {
  // Textos cortos y de largo parecido para que las etiquetas de las tres opciones midan casi lo mismo.
  const atsText = !state.ats ? "Sin optimizar" : state.ats.validated === false ? "Con sugerencias" : "Optimizado"
  const atsDone = !!state.ats && state.ats.validated !== false
  return [
    { id: "ats", title: "Optimizar para ATS", description: "Una copia de tu CV que los filtros de selección leen sin errores, en PDF y Word.", status: { text: atsText, done: atsDone } },
    { id: "validate", title: "Validar mis datos", description: "Confirma lo que leímos para comparar las ofertas con tus datos.", status: { text: state.validated ? "Validado" : "Sin validar", done: state.validated } },
    { id: "offer", title: "Continuar con una oferta", description: state.validated ? "Pega una oferta y armamos tu CV para ella." : "Pega una oferta y armamos tu CV para ella. Puedes validar después." },
  ]
}
