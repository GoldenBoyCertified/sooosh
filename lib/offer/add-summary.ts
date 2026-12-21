import type { AddResult } from "./add-link"

/** El resultado de `addLink` en una sola frase para quien no es la pantalla de Sooosh (asistente de IA, Discord). */
export function summarizeAdd(r: AddResult): { ok: boolean; mensaje: string; titulo?: string; yaLaTenias?: boolean } {
  const b = r.body as { error?: string; created?: boolean; title?: string; needsPage?: boolean }
  if (r.status >= 400 || b.error) return { ok: false, mensaje: b.error ?? "No se pudo guardar." }
  if (b.needsPage) return { ok: false, mensaje: "Esa página pide iniciar sesión y no se pudo leer. Guárdala desde el Atajo o pega su texto en Sooosh." }
  return { ok: true, titulo: b.title, yaLaTenias: b.created === false, mensaje: b.created === false ? "Ya la tenías guardada." : "Guardada en Sooosh." }
}
