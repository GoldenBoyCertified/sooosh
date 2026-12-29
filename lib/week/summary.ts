/** «Tu semana»: lo que cambió en tus ofertas guardadas, calculado solo con lo que ya guardamos (sin estados manuales ni datos nuevos). */
export type WeekOffer = { id: string; title: string; company: string | null; status: "vigente" | "finalizada" | "sin_verificar"; savedAt: string; validThrough?: string | null; closedDetectedAt?: string | null }
export type WeekItem = { id: string; title: string; company: string | null; /** días hasta el cierre (0 = hoy) o desde que cerró */ days: number }
export type WeekSummary = { closingSoon: WeekItem[]; closedRecently: WeekItem[]; savedThisWeek: number; /** las guardadas en los últimos 7 días (`days` = desde que se guardaron) */ fresh: WeekItem[]; stale: WeekItem[] }

const DAY = 86_400_000
export const WEEK_DAYS = 7
/** Una oferta sin verificar o vigente que lleva más de este tiempo guardada y no se ha movido: conviene decidir. */
export const STALE_DAYS = 21

const days = (ms: number) => Math.floor(ms / DAY)

export function buildWeek(offers: WeekOffer[], now: Date = new Date()): WeekSummary {
  const t = now.getTime()
  const item = (o: WeekOffer, d: number): WeekItem => ({ id: o.id, title: o.title, company: o.company, days: d })
  const closingSoon: WeekItem[] = []
  const closedRecently: WeekItem[] = []
  const stale: WeekItem[] = []
  const fresh: WeekItem[] = []
  for (const o of offers) {
    const saved = Date.parse(o.savedAt)
    if (Number.isFinite(saved) && t - saved <= WEEK_DAYS * DAY && t >= saved) fresh.push(item(o, days(t - saved)))
    if (o.status === "finalizada") {
      const c = o.closedDetectedAt ? Date.parse(o.closedDetectedAt) : NaN
      if (Number.isFinite(c) && t - c >= 0 && t - c <= WEEK_DAYS * DAY) closedRecently.push(item(o, days(t - c)))
      continue
    }
    const v = o.validThrough ? Date.parse(o.validThrough) : NaN
    if (Number.isFinite(v) && v >= t - DAY && v - t <= WEEK_DAYS * DAY) { closingSoon.push(item(o, Math.max(0, Math.ceil((v - t) / DAY)))); continue }
    if (Number.isFinite(saved) && t - saved > STALE_DAYS * DAY) stale.push(item(o, days(t - saved)))
  }
  closingSoon.sort((a, b) => a.days - b.days)
  closedRecently.sort((a, b) => a.days - b.days)
  stale.sort((a, b) => b.days - a.days)
  fresh.sort((a, b) => a.days - b.days)
  return { closingSoon, closedRecently, savedThisWeek: fresh.length, fresh, stale }
}

export const weekIsEmpty = (w: WeekSummary) => !w.closingSoon.length && !w.closedRecently.length && !w.stale.length
