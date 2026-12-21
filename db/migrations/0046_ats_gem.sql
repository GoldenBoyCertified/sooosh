-- Gem como sistema de selección del directorio de empresas: ver lib/sources/adapters/gem.ts. El «token» es el nombre del tablero (jobs.gem.com/{tablero}).
alter table public.source_companies drop constraint if exists source_companies_ats_check;
alter table public.source_companies add constraint source_companies_ats_check
  check (ats in ('greenhouse','lever','ashby','workable','recruitee','smartrecruiters','personio','bamboohr','workday','teamtailor','breezy','gem'));
