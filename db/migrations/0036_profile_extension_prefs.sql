-- Sooosh · preferencias de la extensión de formularios en la cuenta (8-dic-2026, Fase 4a; decisión de Juan del 7-dic-2026).
-- `{ showSend, autoAccept }`: «Mostrar el botón Enviar en el widget» y «Aceptar solo las casillas de aceptación». Ambas apagadas por defecto.
-- Va en la fila del perfil (RLS ya activa en `profiles`); nunca contiene datos del CV.
alter table public.profiles add column if not exists extension_prefs jsonb;
alter table public.profiles drop constraint if exists profiles_extension_prefs_size;
alter table public.profiles add constraint profiles_extension_prefs_size check (extension_prefs is null or pg_column_size(extension_prefs) <= 2000);
