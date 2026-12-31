// Barrido del puntaje de calidad (31-dic-2026, ETAPA SOMBRA): calcula `jobs.quality` y `jobs.quality_why` de las ofertas activas y ocultas.
// Sin `--aplicar` solo muestra la distribución (simulación). Con `--aplicar` escribe SOLO esas dos columnas; no cambia estado, texto ni orden.
// La frescura cambia con el tiempo: conviene repetirlo (a mano, o en el cron cuando se apruebe la etapa siguiente).
//   node --env-file-if-exists=.env.local scripts/qa/backfill-quality.mjs [--aplicar]
import "../ts-alias.mjs"
import postgres from "postgres"

const { scoreJob } = await import("../../lib/jobs/quality.ts")
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const go = process.argv.includes("--aplicar")
const rows = await sql`select id, title, company, country, location_text, work_mode, employment_type, seniority, role_family, skills, salary, apply, offer, posted_at, created_at, last_seen_at, source_key, origin, link_checked_at, link_strikes from jobs where status in ('activa','oculta')`
const out = []
const bands = { "0-24": 0, "25-39": 0, "40-69": 0, "70-100": 0 }
const bySource = {}
for (const r of rows) {
  const q = scoreJob({ title: r.title, company: r.company, country: r.country, locationText: r.location_text, workMode: r.work_mode, employmentType: r.employment_type, seniority: r.seniority, roleFamily: r.role_family, skills: r.skills, salary: r.salary, apply: r.apply, offer: r.offer, postedAt: r.posted_at, createdAt: r.created_at, lastSeenAt: r.last_seen_at, sourceKey: r.source_key, origin: r.origin, linkCheckedAt: r.link_checked_at, linkStrikes: r.link_strikes })
  out.push({ id: r.id, q })
  bands[q.score < 25 ? "0-24" : q.score < 40 ? "25-39" : q.score < 70 ? "40-69" : "70-100"]++
  const s = String(r.source_key ?? "manual").split(":")[0]
  ;(bySource[s] ??= []).push(q.score)
}
console.log(`${rows.length} ofertas calculadas. Franjas:`, bands)
for (const [s, a] of Object.entries(bySource).sort((x, y) => y[1].length - x[1].length)) console.log(`  ${s.padEnd(12)} n=${String(a.length).padStart(5)}  promedio=${Math.round(a.reduce((x, y) => x + y, 0) / a.length)}  <25: ${a.filter((x) => x < 25).length}`)
if (go) {
  const B = 500
  for (let i = 0; i < out.length; i += B) {
    const c = out.slice(i, i + B)
    await sql`update jobs j set quality = v.q, quality_why = string_to_array(v.w, '|') from (select unnest(${c.map((x) => x.id)}::uuid[]) id, unnest(${c.map((x) => x.q.score)}::int[]) q, unnest(${c.map((x) => x.q.why.join("|"))}::text[]) w) v where j.id = v.id`
  }
  console.log(`Guardado en ${out.length} ofertas.`)
} else console.log("(simulación: usa --aplicar para guardar)")
await sql.end()
