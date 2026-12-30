// Barrido (30-dic-2026): busca correos de postulación en el texto de las ofertas ya cargadas y guarda la vía en `jobs.apply`, para la marca «Aplica vía mail».
// Antes la lectura del feed no pasaba el texto a `detectApply`, así que ninguna oferta tenía correo. Solo lee la base y escribe `apply` de las que SÍ traen correo.
//   node --env-file-if-exists=.env.local scripts/qa/backfill-apply-mail.mjs [--aplicar]
import "../ts-alias.mjs"
import postgres from "postgres"

const { detectApply } = await import("../../lib/jobs/apply.ts")
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const go = process.argv.includes("--aplicar")
const rows = await sql`select id, source_url, apply, offer from jobs where status = 'activa' and offer::text ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'`
let hit = 0
for (const r of rows) {
  const o = r.offer ?? {}
  const text = [o.title, o.summary, ...(o.requirements ?? []), ...(o.niceToHave ?? []), ...(o.responsibilities ?? []), ...(o.benefits ?? [])].filter(Boolean).join("\n") + "\n" + JSON.stringify(o)
  const apply = detectApply({ sourceUrl: r.source_url, text })
  if (!apply.emails?.length) continue
  hit++
  console.log(`${r.id.slice(0, 8)} ${String(o.title ?? "").slice(0, 50)} → ${apply.emails.join(", ")}`)
  if (go) await sql`update jobs set apply = ${sql.json(apply)} where id = ${r.id}`
}
console.log(`\n${rows.length} ofertas con algo parecido a un correo; ${hit} con correo de postulación${go ? " (guardadas)" : " (simulación: usa --aplicar)"}`)
await sql.end()
