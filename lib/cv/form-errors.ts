/**
 * Mensajes de error del formulario del CV en español (Juan, 4-dic-2026): sin esto salen los de zod en inglés («Too small: expected string to have >=1 characters»). Se pasa al resolver de react-hook-form:
 * `zodResolver(cvSchema, { error: spanishFormError })`. Devuelve `undefined` para lo que no se conoce (queda el mensaje por defecto).
 */
type Issue = { code?: string; origin?: string; minimum?: number | bigint; maximum?: number | bigint; input?: unknown }

export function spanishFormError(iss: Issue): string | undefined {
  if (iss.code === "too_small") {
    if (iss.origin === "string") return Number(iss.minimum) <= 1 ? "Este campo es obligatorio." : `Escribe al menos ${iss.minimum} caracteres.`
    if (iss.origin === "array") return `Agrega al menos ${iss.minimum}.`
  }
  if (iss.code === "too_big") {
    if (iss.origin === "string") return `Máximo ${Number(iss.maximum).toLocaleString("es")} caracteres.`
    if (iss.origin === "array") return `Máximo ${iss.maximum} elementos.`
  }
  if (iss.code === "invalid_type") return "Revisa este campo."
  return undefined
}
