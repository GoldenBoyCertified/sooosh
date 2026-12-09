-- Sooosh · expectativa salarial para la extensión de formularios (9-dic-2026, Fase 4b; decisión de Juan del 7-dic-2026).
-- `{ enabled, amount?, min?, max?, currency, period, basis }`: lo escribe la persona en Ajustes; nunca se inventa. Solo viaja a la extensión si `enabled` es true.
-- Va en la fila del perfil (RLS ya activa en `profiles`); no contiene datos del CV.
alter table public.profiles add column if not exists salary_expectation jsonb;
alter table public.profiles drop constraint if exists profiles_salary_expectation_size;
alter table public.profiles add constraint profiles_salary_expectation_size check (salary_expectation is null or pg_column_size(salary_expectation) <= 2000);
