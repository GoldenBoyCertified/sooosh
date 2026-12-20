-- Hireline en el catálogo de fuentes: portal de empleo de tecnología de México; sitemap de ofertas + JSON-LD con el lector de portales (robots.txt respetado).
insert into public.sources (key, name, kind, home_url, description, attribution, terms_reviewed_on) values
  ('portal:hireline', 'Hireline', 'Portal', 'https://hireline.io',
   'Portal mexicano de empleo en tecnología. Traemos solo cargos de tecnología, diseño y datos.',
   'Ofertas de Hireline (hireline.io). El botón de postular lleva al portal.', '2026-12-19')
on conflict (key) do nothing;
