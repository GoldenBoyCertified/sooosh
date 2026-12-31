-- Puntaje de calidad de las ofertas (31-dic-2026), ETAPA SOMBRA: se calcula y se guarda, pero nada lo lee todavía.
alter table public.jobs add column if not exists quality smallint;
alter table public.jobs add column if not exists quality_why text[];
