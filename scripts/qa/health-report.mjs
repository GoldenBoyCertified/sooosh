// Informe de salud de los datos (solo lee). Mide cada etapa con datos reales para no depender de impresiones: ofertas sin revisar, antigüedad, fuentes sin verse,
// campos vacíos, ofertas guardadas de LinkedIn. Correrlo antes y después de cada cambio en lectura, vencimiento o búsqueda.
//   node --env-file=.env.local scripts/qa/health-report.mjs
import postgres from "postgres"
const sql = postgres(process.env.DATABASE_URL, { max: 1, prepare: false })
const t = (title, rows) => { console.log(`\n## ${title}`); console.table(rows) }
t("Activas por fuente: nunca revisadas, >30 días, sin verse 7 días", await sql`
  select source_name fuente, count(*)::int activas,
    count(*) filter (where link_checked_at is null)::int nunca_revisadas,
    count(*) filter (where coalesce(posted_at,created_at) < now()-interval '30 days')::int mas_30d,
    count(*) filter (where last_seen_at < now()-interval '7 days')::int sin_verse_7d
  from jobs where status='activa' group by 1 order by 2 desc limit 12`)
t("Totales", await sql`select status, count(*)::int n, pg_size_pretty(sum(pg_column_size(offer))) offer_json from jobs group by 1`)
t("Cierres por revisión de enlace (últimos 7 días) y strikes pendientes", await sql`
  select count(*) filter (where status='activa' and link_strikes>0)::int strikes_pendientes,
         count(*) filter (where status='activa' and link_checked_at > now()-interval '24 hours')::int revisadas_24h,
         count(*) filter (where status='activa' and link_checked_at is null)::int nunca_revisadas from jobs`)
t("Calidad de campos en activas (%)", await sql`
  select round(100.0*count(*) filter (where offer->'description' is not null and jsonb_array_length(offer->'description')>0)/count(*)) con_descripcion,
         round(100.0*count(*) filter (where salary is not null)/count(*)) con_salario,
         round(100.0*count(*) filter (where embedding is not null)/count(*)) con_vector,
         round(100.0*count(*) filter (where length(title)>90)/count(*),1) titulos_largos from jobs where status='activa'`)
t("Ofertas guardadas por personas (tracked_offers)", await sql`
  select status, case when source_url ilike '%linkedin.com/jobs%' then 'linkedin-oferta' when source_url ilike '%linkedin.com%' then 'linkedin-post' else 'otro' end tipo,
         count(*)::int n, max(last_checked_at) ultima_revision from tracked_offers group by 1,2 order by 3 desc`)
await sql.end()
