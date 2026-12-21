-- Vínculo entre una cuenta de Discord y una cuenta de Sooosh (app de usuario «Guardar en Sooosh», Juan 21-dic-2026). Solo el id numérico de Discord; nunca mensajes ni nombres.
create table if not exists public.discord_links (
  discord_user_id text primary key,
  user_id uuid not null unique references auth.users (id) on delete cascade,
  -- huella de la clave del Atajo con la que se vinculó: si la persona la anula o la cambia, este vínculo deja de valer
  key_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.discord_links enable row level security;
revoke all on public.discord_links from anon, authenticated;
