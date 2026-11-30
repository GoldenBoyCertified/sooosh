-- Almacén TEMPORAL del archivo de CV mientras se lee (producción: Vercel no admite cuerpos de más de ~4,5 MB ni escribir en disco).
-- Cubo PRIVADO, sin políticas en storage.objects: solo la clave de servicio (servidor) lo toca; el navegador sube con una URL firmada de un solo uso.
-- Los archivos se borran al reemplazar o quitar el CV y, como red de seguridad, la tarea `uploads` de `pnpm sync` borra los de más de 24 h.
insert into storage.buckets (id, name, public, file_size_limit)
values ('cv-uploads', 'cv-uploads', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;
