-- Empresas del directorio (aún sin tablero que leer) que la persona sigue con la campana: cuando una abra tablero, se avisa y pasa a «empresas que sigues».
create table if not exists public.followed_candidates (
  user_id uuid not null references auth.users (id) on delete cascade,
  candidate_id uuid not null references public.company_candidates (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, candidate_id)
);
alter table public.followed_candidates enable row level security;
revoke all on public.followed_candidates from anon, authenticated;
