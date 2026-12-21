-- Empresas candidatas a entrar al directorio (Juan, 21-dic-2026, plan de cobertura): se descubren por nombre o dominio y avanzan por estados
-- hasta tener un tablero que leer. Ver lib/sources/candidates.ts y docs/MERCADO-EMPLEO-COLOMBIA.md.
create table if not exists public.company_candidates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  domain text,
  country text,
  origin text not null default 'manual',
  status text not null default 'descubierta' check (status in ('descubierta','dominio_hallado','pagina_hallada','ats_detectado','activa','sin_tablero','descartada')),
  careers_url text,
  ats text,
  token text,
  platform text,
  note text,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (name)
);
alter table public.company_candidates enable row level security;
revoke all on public.company_candidates from anon, authenticated;
