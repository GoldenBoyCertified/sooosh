// Recalcula el puntaje de calidad con la MISMA función que usa el cron (`refreshQuality`). Escribe solo lo que cambió.
//   node --env-file-if-exists=.env.local scripts/qa/refresh-quality.mjs
import "../ts-alias.mjs"
const { getDb } = await import("../../lib/db/index.ts")
const { refreshQuality } = await import("../../lib/jobs/quality-refresh.ts")
const t0 = Date.now()
const r = await refreshQuality(getDb())
console.log(`${r.checked} revisados, ${r.changed} actualizados en ${Date.now() - t0} ms`)
process.exit(0)
