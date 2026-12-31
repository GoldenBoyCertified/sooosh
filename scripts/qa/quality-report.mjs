// Radiografía de CALIDAD de las ofertas activas (solo lee; 31-dic-2026). Base de los criterios de `docs/CALIDAD-DE-OFERTAS.md`.
//   node --env-file-if-exists=.env.local scripts/qa/quality-report.mjs
import postgres from "postgres"
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const [r] = await sql`
  with j as (select id, title, company, country, coalesce(posted_at, created_at) pub, last_seen_at,
    length(coalesce(array_to_string(array(select jsonb_array_elements_text(offer->'description')), ' '), '')) dlen,
    coalesce(jsonb_array_length(offer->'requirements'), 0) + coalesce(jsonb_array_length(offer->'responsibilities'), 0) nst, cardinality(skills) nsk
    from jobs where status = 'activa')
  select count(*)::int total,
    count(*) filter (where now() - pub > interval '40 days')::int mas40d,
    count(*) filter (where now() - pub > interval '90 days')::int mas90d,
    count(*) filter (where now() - pub > interval '40 days' and last_seen_at < now() - interval '3 days')::int mas40d_sin_ver,
    count(*) filter (where now() - pub > interval '40 days' and last_seen_at >= now() - interval '3 days')::int mas40d_aun_publicada,
    count(*) filter (where dlen < 200 and nst = 0 and nsk = 0)::int vacia,
    count(*) filter (where dlen < 400 and nst = 0)::int fina,
    count(*) filter (where company is null or length(trim(company)) < 2)::int sin_empresa,
    count(*) filter (where country is null)::int sin_pais,
    count(*) filter (where length(title) < 10)::int titulo_corto
  from j`
console.log(r)
await sql.end()
