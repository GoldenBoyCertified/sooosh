-- Sooosh · perfil de «Your resume» en la cuenta (3-dic-2026, pedido de Juan: esa vista es un perfil APARTE; subir un CV nuevo no lo toca y todo lo que se escribe queda en la base de datos).
-- El JSON del CV que se edita en «Your resume» (incluye los grupos de titulares) y cuándo se guardó por última vez. Va en la fila del perfil (RLS ya activa en `profiles`); no contiene el archivo original.
alter table public.profiles add column if not exists resume jsonb;
alter table public.profiles drop constraint if exists profiles_resume_size;
alter table public.profiles add constraint profiles_resume_size check (resume is null or pg_column_size(resume) <= 200000);
