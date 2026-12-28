-- Verificación automática de ofertas del buscador (fase `verify` de `pnpm sync`): cuándo se revisó el enlace por última vez y cuántas veces seguidas dio señal de cierre.
alter table public.jobs add column if not exists link_checked_at timestamptz;
alter table public.jobs add column if not exists link_strikes smallint not null default 0;
create index if not exists jobs_link_check_idx on public.jobs (link_checked_at nulls first) where status = 'activa';
