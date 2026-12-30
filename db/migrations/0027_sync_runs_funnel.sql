-- Embudo de cada lectura (leídas → inválidas → fuera de región → no-tech → duplicadas → guardadas): hasta hoy lo descartado era invisible.
alter table public.sync_runs add column if not exists funnel jsonb;
