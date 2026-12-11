-- Sooosh · banco de historias (11-dic-2026): los logros que la persona confirma, para responder las preguntas abiertas de las postulaciones sin inventar nada.
-- `[{ id, title, context, action, result, metric, skills[], link, source, updatedAt }]`, hasta 12. Va en la fila del perfil (RLS ya activa en `profiles`).
alter table public.profiles add column if not exists stories jsonb;
alter table public.profiles drop constraint if exists profiles_stories_size;
alter table public.profiles add constraint profiles_stories_size check (stories is null or pg_column_size(stories) <= 40000);
