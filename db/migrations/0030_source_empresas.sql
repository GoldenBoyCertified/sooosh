-- Sitios de empleo de empresas colombianas (Terpel, Ecopetrol, ISA, Colsubsidio, Choucair, Sofka) en el catálogo de fuentes. Se leen con robots.txt y sitemap abiertos;
-- cada oferta trae datos estructurados (JSON-LD o microdatos). Ver lib/sources/portals/empresas.ts.
insert into public.sources (key, name, kind, home_url, description, attribution, terms_reviewed_on) values
  ('portal:empresas', 'Sitios de empleo de empresas', 'Portal', null,
   'Sitios de empleo de empresas colombianas (Terpel, Ecopetrol, ISA, Colsubsidio, Choucair, Sofka…). Traemos todos los cargos, los de tecnología primero.',
   'Ofertas publicadas por cada empresa en su propio sitio de empleo. El botón de postular lleva a su página.', '2026-11-30')
on conflict (key) do nothing;
