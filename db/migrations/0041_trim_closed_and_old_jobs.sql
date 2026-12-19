-- Ahorro de espacio (19-dic-2026): las ofertas cerradas pierden su vector (no se usa en la búsqueda) y las activas publicadas hace más de 45 días se cierran
-- (la sincronización ya no las guarda). Después de ejecutar esto, correr APARTE `vacuum full public.jobs;` (no puede ir dentro de una transacción) para devolver el espacio al disco.
update public.jobs set embedding = null where status = 'cerrada' and embedding is not null;
update public.jobs set status = 'cerrada', embedding = null where status = 'activa' and posted_at is not null and posted_at < now() - interval '45 days';
