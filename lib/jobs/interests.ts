import { classifyRole } from "@/lib/jobs/classify"

/** Las familias de cargo (`desarrollo`, `diseno-digital`…) a las que apuntan los cargos de interés de una persona (texto libre del perfil). Sin repetir y sin los que no se reconocen. */
export function familiesOfInterests(roles: string[]): string[] {
  const out = new Set<string>()
  for (const r of roles) {
    const c = classifyRole({ title: r })
    if (c.tech && c.family) out.add(c.family)
  }
  return [...out]
}
