// ¿Cuántas ofertas nuevas debería ver alguien a cierta hora? Cuenta, por hora de Colombia, lo que entró a Sooosh. Solo lee.
//   node --env-file=.env.local scripts/qa/new-count.mjs "2026-12-28 21:00" "2026-12-29 10:00"
import postgres from "postgres"
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const [from, to] = [process.argv[2], process.argv[3]]
const r = await sql`select count(*)::int total, count(*) filter (where status='activa')::int activas, count(*) filter (where status='activa' and (regions @> ARRAY['LATAM']::text[] or country in ('CO'))) latam_co
  from jobs where created_at >= (${from}::timestamp at time zone 'America/Bogota') and created_at < (${to}::timestamp at time zone 'America/Bogota')`
console.log(`Entre ${from} y ${to} (hora Colombia):`, r[0])
await sql.end()
