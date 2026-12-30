-- Sooosh · reglas de cargos editables (Juan, 30-dic-2026): palabras que ubican un título en una familia (incluir) o lo sacan del alcance (excluir),
-- sin desplegar código. Las lee la sincronización al iniciar y se suman a las reglas fijas de lib/jobs/classify.ts.
create table if not exists public.role_rules (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('incluir', 'excluir')),
  family text,
  words text[] not null check (cardinality(words) between 1 and 8),
  match_all boolean not null default true,
  note text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (kind = 'excluir' or family is not null)
);
alter table public.role_rules enable row level security;
revoke all on public.role_rules from anon, authenticated;
