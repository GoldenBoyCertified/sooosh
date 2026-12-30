// Auditoría de una fuente tipo portal ANTES de activarla (fase 5 del plan «no perder ofertas», 30-dic-2026).
//   node --env-file-if-exists=.env.local scripts/qa/audit-source.mjs magneto [50]
// Lee SOLO el sitemap (cero páginas de ofertas): cuenta los avisos, cuántos clasifica como del sector, y lista los títulos que descarta
// pero que mencionan algo del sector («sospechosos») para que una persona confirme que no se pierde nada valioso. Ver `docs/FUENTES-DE-EMPLEO.md` → «Lista de control».
import "../ts-alias.mjs"

const key = process.argv[2]
const n = Number(process.argv[3] ?? 50)
const { PORTALS, fetchPortal } = await import("../../lib/sources/portals/portal.ts")
const { isSuspicious } = await import("../../lib/jobs/suspicious.ts")
const { classifyRole } = await import("../../lib/jobs/classify.ts")
const cfg = PORTALS.find((p) => p.key === key)
if (!cfg) {
  console.error(`Portal «${key}» no existe. Opciones: ${PORTALS.map((p) => p.key).join(", ")}`)
  process.exit(1)
}
const r = await fetchPortal({ ...cfg }, { known: new Set(), maxPages: 0, onlyTech: true, doubtful: 0, sampleSize: 100000, pauseMs: 300 })
for (const note of r.notes ?? []) console.log(note)
const all = r.prefilteredSample ?? [] // con 0 páginas todo cuenta como «descartado»: se separa lo que el clasificador SÍ acepta
const dropped = all.filter((t) => !classifyRole({ title: t }).tech)
const suspects = [...new Set(dropped.filter((t) => isSuspicious(t)))]
console.log(`\nDel sector por el título: ${all.length - dropped.length} de ${all.length}. Descartados por el título: ${dropped.length}. Sospechosos (mencionan algo del sector): ${suspects.length}.`)
console.log(`\nLos ${Math.min(n, suspects.length)} primeros sospechosos (confirma que NINGUNO es una oferta valiosa; si alguno lo es, agrega su caso a tests/fixtures/gold-titles.json y arregla la regla):`)
for (const t of suspects.slice(0, n)) console.log(`  · ${t}`)
