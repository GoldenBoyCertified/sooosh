-- Ofertas guardadas desde publicaciones de LinkedIn sin fecha: la fecha sale del número del enlace (ver lib/linkedin/post-date.ts).
update public.tracked_offers
set posted_at = to_timestamp((substring(source_url from '(?:activity|share|ugcPost)[-:](\d{18,19})')::numeric / 4194304) / 1000.0)
where posted_at is null
  and source_url ~* 'linkedin\.com'
  and substring(source_url from '(?:activity|share|ugcPost)[-:](\d{18,19})') is not null
  and to_timestamp((substring(source_url from '(?:activity|share|ugcPost)[-:](\d{18,19})')::numeric / 4194304) / 1000.0) between timestamptz '2015-01-01' and now() + interval '1 day';
