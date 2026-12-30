-- Límite de peticiones compartido entre instancias (rutas pesadas y públicas): una fila por clave y minuto. Lo limpia la sincronización (más de 1 h).
create table if not exists public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  n integer not null default 1,
  primary key (key, window_start)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;
