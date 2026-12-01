import type { CV } from "@/lib/schemas/cv"

/** Un logro del CV sin ninguna cifra, con el puesto al que pertenece. */
export type WeakBullet = { text: string; where: string }

/**
 * Los logros que más se benefician de una cifra real (1-dic-2026): los de los puestos más recientes, SIN ningún número, ordenados como aparecen en el CV (los primeros son los que más se leen). Solo se
 * proponen los que tienen algo que medir: una frase de más de 4 palabras. `skip` deja fuera los ya reescritos.
 */
export function weakBullets(cv: CV, opts: { limit?: number; skip?: ReadonlySet<string> } = {}): WeakBullet[] {
  const out: WeakBullet[] = []
  for (const e of cv.experience.slice(0, 3)) {
    for (const b of e.bullets.slice(0, 4)) {
      if (/\d/.test(b) || b.split(/\s+/).length <= 4 || opts.skip?.has(b)) continue
      out.push({ text: b, where: `${e.role} · ${e.company}` })
    }
  }
  return out.slice(0, opts.limit ?? 3)
}

/** Cambia, en la experiencia, cada logro `from` por su versión con la cifra real `to`. No toca nada más. */
export function applyBulletEdits(cv: CV, edits: readonly { from: string; to: string }[]): CV {
  if (edits.length === 0) return cv
  const map = new Map(edits.map((e) => [e.from, e.to]))
  return { ...cv, experience: cv.experience.map((e) => ({ ...e, bullets: e.bullets.map((b) => map.get(b) ?? b) })) }
}
