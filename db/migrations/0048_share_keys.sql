-- Clave personal del Atajo «Guardar en Sooosh» (Juan, 21-dic-2026): permite SOLO agregar ofertas a su cuenta sin sesión. Se guarda el hash, nunca la clave.
create table if not exists public.share_keys (
  user_id uuid primary key references auth.users (id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now()
);
alter table public.share_keys enable row level security;
revoke all on public.share_keys from anon, authenticated;
