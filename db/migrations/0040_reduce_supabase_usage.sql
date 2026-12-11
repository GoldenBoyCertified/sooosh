-- Reduce el consumo de Supabase (11-dic-2026): la sincronización corre cada 6 h (antes cada 3 h) y se elimina el índice HNSW de embeddings
-- (149 MB, 1 solo uso): con ~20.000 ofertas la búsqueda semántica recorre la tabla sin él y da resultados exactos.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.alter_job((select jobid from cron.job where jobname = 'sooosh-sync-dispatch'), schedule := '17 */6 * * *');
  end if;
end $$;
drop index if exists public.jobs_embedding_idx;
