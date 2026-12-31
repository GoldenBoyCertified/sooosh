-- Motivo y fecha de las ofertas ocultas por calidad (31-dic-2026). Ocultar (status = 'oculta') no borra: la fila queda y la lectura de la fuente no la reactiva.
alter table public.jobs add column if not exists hidden_reason text;
alter table public.jobs add column if not exists hidden_at timestamptz;
