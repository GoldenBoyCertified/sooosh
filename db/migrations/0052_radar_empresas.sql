-- Radar de empresas (21-dic-2026): avisa cuando una empresa que sigues publica ofertas nuevas. `radar_at` = hasta cuándo ya se revisó (al seguir una empresa empieza en ese momento: no se avisa de lo viejo).
alter table public.followed_companies add column if not exists radar_at timestamptz not null default now();
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('alerta', 'oferta_cerrada', 'empresa_nueva'));
