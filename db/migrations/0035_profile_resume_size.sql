-- Sooosh · más espacio para el perfil de «Your resume» (4-dic-2026, pedido de Juan: descripciones del resumen mucho más extensas).
-- El tope de tamaño del JSON del perfil sube de 200 KB a 500 KB (6 descripciones de hasta 10.000 caracteres más el resto del CV caben de sobra).
alter table public.profiles drop constraint if exists profiles_resume_size;
alter table public.profiles add constraint profiles_resume_size check (resume is null or pg_column_size(resume) <= 500000);
