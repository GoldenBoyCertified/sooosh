-- Las ofertas que entran solas desde las alertas de LinkedIn tienen su propio origen y su propio tope (Juan, 21-dic-2026).
alter table public.tracked_offers drop constraint if exists tracked_offers_origin_check;
alter table public.tracked_offers add constraint tracked_offers_origin_check check (origin in ('enlace', 'buscador', 'texto', 'alerta'));
