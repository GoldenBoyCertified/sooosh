/**
 * Lleva a un campo de «Your resume» aunque esté en una fila plegada (Juan, 4-dic-2026): pide abrir la fila (`resume-reveal`), espera a que termine de abrirse y entonces se desplaza hasta el campo y le da el
 * foco. Lo usan la tarjeta de avance («Continúa con…») y el estado «Sin guardar: revisa los campos».
 */
const SECTION_ID: Record<string, string> = { header: "datos", summary: "resumen", summaryGroups: "resumen", experience: "experiencia", education: "educacion", skills: "habilidades", languages: "idiomas", projects: "proyectos", availability: "disponibilidad" }
const FOCUSABLE = "input:not([type=hidden]), textarea, select, button"

export function revealField(target: string, reduce: boolean): void {
  const folded = !!document.getElementById(target)?.closest("[inert]")
  window.dispatchEvent(new CustomEvent("resume-reveal", { detail: { target } }))
  setTimeout(
    () => {
      // Un campo sin identificador propio (botones de alternancia, interruptores): se lleva a su sección.
      const el = document.getElementById(target) ?? document.getElementById(SECTION_ID[target.split(".")[0]] ?? "")
      if (!el) return
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" })
      // Se enfoca al terminar el desplazamiento (sin `preventScroll` el navegador daría un salto brusco a mitad del movimiento).
      setTimeout(() => (el.matches(FOCUSABLE) ? el : el.querySelector<HTMLElement>(FOCUSABLE))?.focus({ preventScroll: true }), reduce ? 0 : 450)
    },
    folded ? 450 : 50, // una fila plegada tarda ~0,4 s en abrirse
  )
}

/** La ruta del primer campo con error (en el orden del formulario), p. ej. «experience.1.role». */
export function firstErrorPath(errors: unknown, prefix = ""): string | null {
  if (!errors || typeof errors !== "object") return null
  const e = errors as Record<string, unknown>
  if (typeof e.message === "string" && typeof e.type === "string") return prefix || null
  for (const [k, v] of Object.entries(e)) {
    if (k === "ref" || k === "root") continue
    const found = firstErrorPath(v, prefix ? `${prefix}.${k}` : k)
    if (found) return found
  }
  return null
}
