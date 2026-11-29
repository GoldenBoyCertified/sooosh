-- BambooHR como sistema de selección del directorio de empresas (Konfío, Albo, Bold…): ver lib/sources/adapters/bamboohr.ts.
alter table public.source_companies drop constraint if exists source_companies_ats_check;
alter table public.source_companies add constraint source_companies_ats_check
  check (ats in ('greenhouse','lever','ashby','workable','recruitee','smartrecruiters','personio','bamboohr'));
