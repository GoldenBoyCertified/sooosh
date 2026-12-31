// Prueba de UNA lectura de Workday desde esta máquina (sin guardar nada): ¿limita Workday esta dirección?
//   node --env-file-if-exists=.env.local scripts/qa/probe-workday.mjs medtronic.wd1.MedtronicCareers
import "../ts-alias.mjs"
const { fetchWorkday } = await import("../../lib/sources/adapters/workday.ts")
const token = process.argv[2]
const t0 = Date.now()
try {
  const r = await fetchWorkday(token, token, { maxList: 40, maxDetails: 0, known: new Set() })
  console.log(`${token}: OK ${r.jobs.length} ofertas en ${Date.now() - t0} ms`)
} catch (e) { console.log(`${token}: ERROR ${e.message} en ${Date.now() - t0} ms`) }
