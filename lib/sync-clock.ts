/**
 * El reloj de la actualización de ofertas: la base de datos lanza la corrida a los :17 de cada tercera hora UTC (0, 3, 6… 21), docs/SINCRONIZACION.md.
 * Como el horario es fijo, la próxima se calcula en el navegador sin pedir nada al servidor. Si se cambia el cron en Supabase, se cambia aquí.
 */
const CYCLE_MS = 3 * 60 * 60 * 1000
const OFFSET_MS = 17 * 60 * 1000
/** Lo que tarda una corrida en leer las fuentes (593 s medidos, docs/SINCRONIZACION.md): ese rato se muestra «Actualizando». */
const RUN_MS = 10 * 60 * 1000
/** Tras lanzarse, una corrida puede tardar en arrancar (cola de GitHub) y durar hasta ~40 min: en ese rato se pregunta al servidor si de verdad corre. Fuera de él, no se consulta. */
const WATCH_MS = 40 * 60 * 1000

export type SyncClock = { updating: boolean; /** conviene preguntar al servidor si hay una corrida en curso */ watch: boolean; msLeft: number; progress: number }

export function syncClock(now: number): SyncClock {
  const since = (((now - OFFSET_MS) % CYCLE_MS) + CYCLE_MS) % CYCLE_MS // ms desde la última corrida lanzada
  return { updating: since < RUN_MS, watch: since < WATCH_MS, msLeft: CYCLE_MS - since, progress: Math.round((since / CYCLE_MS) * 100) }
}

/** «en 1 h 12 min», «en 8 min», «en menos de 1 min». */
export function untilText(ms: number): string {
  const min = Math.ceil(ms / 60000)
  if (min <= 1) return "en menos de 1 min"
  const h = Math.floor(min / 60)
  return h > 0 ? `en ${h} h ${min % 60} min` : `en ${min} min`
}
