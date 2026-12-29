// Muestra de ofertas activas viejas por fuente: abre cada enlace (1 petición cada 1,5 s por sitio) y cuenta cuántas ya están muertas. Solo lee; no escribe nada. Sirve para calibrar los plazos de vencimiento con datos.
//   node --env-file=.env.local scripts/qa/expiry-sample.mjs [mínimoDías=21] [porFuente=15]
import "../ts-alias.mjs"
import postgres from "postgres"
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const { probeOfferLink } = await import("../../lib/tracking/liveness.ts")
const minDays = Number(process.argv[2] ?? 21)
const per = Number(process.argv[3] ?? 15)
const sources = ["chiletrabajos", "magneto", "trabajando", "luk", "infoempleo", "hireline", "Himalayas", "Jobicy"]
const out = {}
for (const s of sources) {
  const rows = await sql`select id, coalesce(nullif(apply->>'url',''), source_url) u, extract(day from now()-coalesce(posted_at,created_at))::int age from jobs
    where status='activa' and source_name = ${s} and coalesce(posted_at,created_at) < now() - make_interval(days => ${minDays}) order by random() limit ${per}`
  const t = { alive: 0, dead: 0, unknown: 0, reasons: {}, ages: [] }
  for (const r of rows) {
    const v = await probeOfferLink(r.u)
    t[v.state]++
    t.reasons[v.reason.slice(0, 60)] = (t.reasons[v.reason.slice(0, 60)] ?? 0) + 1
    t.ages.push(`${r.age}d:${v.state[0]}`)
    await new Promise((res) => setTimeout(res, 1500))
  }
  out[s] = t
  console.log(s, `n=${rows.length} vivas=${t.alive} muertas=${t.dead} dudosas=${t.unknown}`, JSON.stringify(t.reasons), t.ages.join(" "))
}
await sql.end(); process.exit(0)
