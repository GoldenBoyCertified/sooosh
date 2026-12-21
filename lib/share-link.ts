/** «Compartir → Guardar en Sooosh»: de lo que manda el Atajo o el menú de compartir se saca el enlace, y se recuerda si toca entrar primero. */
export const PENDING_COOKIE = "ct_pending"

/** El primer enlace http(s) que venga en `link`, `url`, `texto` o `text` (la app de LinkedIn comparte a veces un texto con el enlace dentro). */
export function sharedLink(params: Record<string, string | string[] | undefined>): string | null {
  for (const key of ["link", "url", "texto", "text"]) {
    const v = params[key]
    const found = (Array.isArray(v) ? v[0] : v)?.match(/https?:\/\/[^\s<>"']+/i)?.[0]
    if (found && found.length <= 1200) return found.replace(/[).,;]+$/, "")
  }
  return null
}

/** Solo se vuelve a una dirección de «guardar» de esta misma app (nunca a una que venga de fuera). */
export const pendingPath = (value: string | undefined): string | null => (value && value.length <= 2000 && /^\/guardar\?[^\s\\]*$/.test(value) ? value : null)
