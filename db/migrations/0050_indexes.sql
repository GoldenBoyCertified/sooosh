-- Índices para consultas frecuentes de la sincronización (21-dic-2026). No cambian datos.
create index if not exists jobs_expiry_idx on public.jobs (valid_through) where status = 'activa' and valid_through is not null;
create index if not exists jobs_pending_vector_idx on public.jobs (id) where status = 'activa' and embedding is null;
create index if not exists followed_companies_company_idx on public.followed_companies (company_id);
