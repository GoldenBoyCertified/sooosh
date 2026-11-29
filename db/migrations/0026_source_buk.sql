-- Tableros de empleo de empresas que usan Buk (Nequi, Cotrafa…) en el catálogo de fuentes. Buk confirmó a Juan (28-nov-2026) que se pueden leer; la
-- identidad de lectura (Twitterbot con SoooshBot dentro) es la que Buk sugirió: ver lib/sources/portals/buk.ts.
insert into public.sources (key, name, kind, home_url, description, attribution, terms_reviewed_on) values
  ('portal:buk', 'Buk (tableros de empresas)', 'Portal', 'https://www.buk.co',
   'Tableros de empleo de empresas que usan Buk (Nequi, Cotrafa, Ceiba…). Traemos solo cargos de tecnología.',
   'Ofertas publicadas por cada empresa en su tablero de Buk, con la autorización de Buk. El botón de postular lleva a su página.', '2026-11-28')
on conflict (key) do nothing;
