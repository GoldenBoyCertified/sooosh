/**
 * Fecha y hora en la zona de Colombia, armadas a mano. `Intl` escribe distinto en Node y en Safari («p. m.» / «p.m.», «dic.» / «dic»), y un texto pintado en el servidor
 * que difiere del del navegador hace fallar la hidratación de React. Esto da el mismo resultado en los dos.
 */
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
const parts = (d: Date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Bogota", hourCycle: "h23", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]))
  return { day: Number(p.day), month: Number(p.month), h: p.hour.padStart(2, "0"), m: p.minute.padStart(2, "0"), s: p.second.padStart(2, "0") }
}
/** «21 dic · 15:53» */
export function stampDayTime(d: Date): string {
  const p = parts(d)
  return `${p.day} ${MONTHS[p.month - 1]} · ${p.h}:${p.m}`
}
/** «15:53:07» */
export function stampTime(d: Date): string {
  const p = parts(d)
  return `${p.h}:${p.m}:${p.s}`
}
