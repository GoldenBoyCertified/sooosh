-- Sooosh · última versión ATS generada, en la cuenta (30-nov-2026, pedido de Juan). Se guarda como DATOS, igual que el CV validado: el documento ATS en formato estructurado (el CV ordenado por
-- el generador), el resultado de su verificación y la fecha. NUNCA los archivos PDF ni Word: se vuelven a armar al descargar, sin IA. Va en la fila del CV activo (RLS ya activa en `cvs`).
-- `cv_validated_at` (dentro del JSON) dice de qué validación del CV salió: si la persona corrige y vuelve a validar su CV, la versión guardada queda desactualizada y no se muestra.
alter table public.cvs add column if not exists ats_version jsonb;
alter table public.cvs drop constraint if exists cvs_ats_version_size;
alter table public.cvs add constraint cvs_ats_version_size check (ats_version is null or pg_column_size(ats_version) <= 200000);
