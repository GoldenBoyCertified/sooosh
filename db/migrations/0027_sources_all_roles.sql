-- Los portales nuevos traen TODOS los cargos (los de tecnología se leen primero); el buscador abre en «Tecnología» y ofrece «Todas las áreas» (decisión del 29-nov-2026).
update public.sources
   set description = replace(description, 'Traemos solo cargos de tecnología.', 'Traemos todos los cargos, los de tecnología primero.'),
       updated_at = now()
 where key in ('portal:magneto', 'portal:luk', 'portal:infoempleo', 'portal:gallito', 'portal:buk');
