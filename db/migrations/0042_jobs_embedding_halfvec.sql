-- Vectores de ofertas a media precisión (19-dic-2026): la mitad de espacio (≈40 MB). El cambio reescribe la tabla (segundos): ejecutarlo cuando NO corra la sincronización.
-- El código convierte la columna con `::extensions.halfvec` en las consultas, así funciona antes y después de este cambio.
alter table public.jobs alter column embedding type extensions.halfvec(1024) using embedding::extensions.halfvec(1024);
