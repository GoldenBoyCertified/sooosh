-- Workday en el catálogo de fuentes (31-dic-2026): sus tableros limitan (429) las direcciones de GitHub, así que tienen su propio turno y se leen solo desde el Mac.
insert into public.sources (key, name, kind, home_url, description, attribution, terms_reviewed_on) values
  ('workday', 'Empresas en Workday', 'Empresas', null,
   'Tableros de empleo de grandes empresas que usan Workday: la oferta original, tal como la escribió la empresa. Se leen desde un equipo propio porque Workday limita las lecturas desde la nube.',
   'Ofertas publicadas por cada empresa en su tablero de Workday. El botón de postular lleva a su página.', '2026-12-31')
on conflict (key) do nothing;
