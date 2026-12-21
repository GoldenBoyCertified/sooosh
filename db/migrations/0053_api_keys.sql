-- Clave personal para conectar un asistente de IA (servidor MCP de Sooosh, Juan 21-dic-2026). Una por persona; se guarda el hash, nunca la clave.
-- Permite: buscar ofertas, leer SUS guardadas y su semana, y guardar un enlace (solo agrega). No borra ni edita nada.
create table if not exists public.api_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table public.api_keys enable row level security;
revoke all on public.api_keys from anon, authenticated;
