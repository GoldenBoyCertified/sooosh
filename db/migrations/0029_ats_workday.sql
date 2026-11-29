-- Workday como sistema de selección del directorio de empresas (Rappi, Repsol…): ver lib/sources/adapters/workday.ts. El «token» es empresa.wdN.Sitio.
alter table public.source_companies drop constraint if exists source_companies_ats_check;
alter table public.source_companies add constraint source_companies_ats_check
  check (ats in ('greenhouse','lever','ashby','workable','recruitee','smartrecruiters','personio','bamboohr','workday'));
