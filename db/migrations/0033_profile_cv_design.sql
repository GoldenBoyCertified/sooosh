-- Sooosh · diseño de los CV en la cuenta (3-dic-2026, pedido de Juan: que los ajustes de «Diseño de tus CV» no se pierdan al recargar, salir y volver a entrar, ni al cambiar de dispositivo).
-- Un JSON pequeño con las opciones elegidas (fuente, tamaños, márgenes…) y si el tamaño de hoja es «según tu país». Va en la fila del perfil (RLS ya activa en `profiles`); nunca contiene datos del CV.
alter table public.profiles add column if not exists cv_design jsonb;
alter table public.profiles drop constraint if exists profiles_cv_design_size;
alter table public.profiles add constraint profiles_cv_design_size check (cv_design is null or pg_column_size(cv_design) <= 4000);
