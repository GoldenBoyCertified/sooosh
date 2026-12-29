-- Búsqueda de ofertas (28-dic-2026): el índice de texto solo cubría título + empresa + lugar, así que buscar una HABILIDAD («figma», «scrum», «wordpress») no encontraba casi nada aunque 211 ofertas la
-- tienen. Ahora cubre además las habilidades, con pesos (título A, empresa y habilidades B, lugar C) y en dos configuraciones: `simple` (palabra exacta, sirve para inglés y siglas) y
-- `spanish` (raíces: «diseñador» ≈ «diseño»). La consulta (lib/jobs/text-query.ts) arma el mismo par.
create or replace function public.f_arr_text(a text[]) returns text
  language sql immutable parallel safe set search_path = ''
  as $$ select coalesce(array_to_string(a, ' '), '') $$;

alter table public.jobs drop column if exists search;
alter table public.jobs add column search tsvector generated always as (
  setweight(to_tsvector('simple', public.f_unaccent(coalesce(title, ''))), 'A') ||
  setweight(to_tsvector('spanish', public.f_unaccent(coalesce(title, ''))), 'A') ||
  setweight(to_tsvector('simple', public.f_unaccent(coalesce(company, '') || ' ' || public.f_arr_text(skills))), 'B') ||
  setweight(to_tsvector('spanish', public.f_unaccent(public.f_arr_text(skills))), 'B') ||
  setweight(to_tsvector('simple', public.f_unaccent(coalesce(location_text, ''))), 'C')
) stored;
create index if not exists jobs_search_idx on public.jobs using gin (search);
