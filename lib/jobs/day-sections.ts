/** Tramos «por cuándo entraron a Sooosh» que encabezan la lista de Ofertas: hoy, ayer, esta semana, la semana pasada, este mes y el mes pasado; luego va la lista normal. Hora local de la persona. */
export type DaySection = { key: "hoy" | "ayer" | "semana" | "pasada" | "mes" | "mespasado"; title: string; from: number; to?: number; limit: number }

export const DAY_TITLES: Record<DaySection["key"], string> = { hoy: "Encontradas hoy", ayer: "Ayer", semana: "Esta semana", pasada: "Semana pasada", mes: "Este mes", mespasado: "Mes pasado" }

export function daySections(now: Date): DaySection[] {
  const day = (d: Date, add = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + add).getTime()
  const t0 = day(now)
  const y0 = day(now, -1)
  const monday = day(now, -((now.getDay() + 6) % 7))
  const thisWeek = Math.min(monday, y0)
  const lastWeek = Math.min(day(new Date(monday), -7), thisWeek)
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime()
  const thisMonth = Math.min(monthStart, lastWeek)
  const prevMonth = Math.min(new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime(), thisMonth)
  const raw: [DaySection["key"], number, number | undefined, number][] = [
    ["hoy", t0, undefined, 300],
    ["ayer", y0, t0, 100],
    ["semana", thisWeek, y0, 100],
    ["pasada", lastWeek, thisWeek, 100],
    ["mes", thisMonth, lastWeek, 100],
    ["mespasado", prevMonth, thisMonth, 100],
  ]
  return raw.filter(([, from, to]) => to === undefined || from < to).map(([key, from, to, limit]) => ({ key, title: DAY_TITLES[key], from, to, limit }))
}
