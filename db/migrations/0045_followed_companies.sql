-- Empresas que sigue cada persona (pestaña «Guardados»). El directorio `source_companies` sigue siendo común; aquí solo se anota quién sigue cuál.
-- Escribe solo el servidor (rol postgres); con la clave pública cada persona solo LEE lo suyo.
create table if not exists public.followed_companies (
  user_id uuid not null references auth.users (id) on delete cascade,
  company_id uuid not null references public.source_companies (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, company_id)
);
alter table public.followed_companies enable row level security;
revoke all on public.followed_companies from anon, authenticated;
grant select on public.followed_companies to authenticated;
drop policy if exists followed_companies_select_own on public.followed_companies;
create policy followed_companies_select_own on public.followed_companies for select to authenticated using ((select auth.uid()) = user_id);
