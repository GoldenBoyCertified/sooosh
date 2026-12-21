/** Los cortes de tiempo con que se separa la lista de ofertas (de la más nueva a la más vieja). */
const HOUR = 3_600_000
const GROUPS = [
  { max: 24 * HOUR, label: "Últimas 24 horas" },
  { max: 7 * 24 * HOUR, label: "Últimos 7 días" },
  { max: 30 * 24 * HOUR, label: "Últimos 30 días" },
] as const

export function ageGroup(iso: string | null | undefined, now = Date.now()): string {
  const t = iso ? Date.parse(iso) : NaN
  if (Number.isNaN(t)) return "Anteriores"
  const age = now - t
  return GROUPS.find((g) => age < g.max)?.label ?? "Anteriores"
}
