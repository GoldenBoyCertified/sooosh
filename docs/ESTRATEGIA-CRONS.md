# Estrategia de los crons: qué se puede mejorar (31-dic-2026)

Estado medido: pg_cron → GitHub Actions (`sync.yml`, cada 3 h, repo público = minutos gratis) → `pnpm sync`. Base 143 MB de 500 MB. Desde el 13-nov: 537.000 actualizaciones de `jobs` frente a 31.000 inserciones (solo el 17 % «calientes»).

## Hecho hoy
- **Workday tiene turno propio, solo desde el Mac** (`TARGETS` → `workday`, `runner: "home"`). Desde GitHub, Workday respondía 429 casi siempre (20 empresas sin leer desde el 22-dic); desde una conexión residencial responde bien (`scripts/qa/probe-workday.mjs`). «Empresas» ya no espera por él. El Mac lo lee cada 6 h por launchd (`app.sooosh.sync`, cada 3 h, cuando está encendido); sin Mac, se marca «atrasada» solo a los 7 días.
- La alerta «rinde poco» ignora «Empresas» (lectura por turnos).

## Ideas ordenadas por valor / riesgo
1. **Lecturas condicionales** (alto valor, riesgo bajo): usar `ETag`/`If-Modified-Since` y el `lastmod` de los sitemaps de los portales para no volver a pedir lo que no cambió. Menos tráfico y menos tiempo por corrida.
2. **No reescribir lo que no cambió** (valor medio, riesgo medio): hoy cada lectura toca `last_seen_at` de cada oferta vista. Mejor un solo `UPDATE … WHERE id = ANY(...)` por lote, y comparar un hash del contenido antes de escribir el resto. Baja el desgaste de la base (no es un límite del plan gratis hoy).
3. **Cadencia adaptativa** (valor medio, riesgo bajo): leer más seguido lo que rinde y menos lo que no trae nada nuevo en N corridas (tableros de empresas sin cambios). Con piso (nunca menos de 1 vez al día).
4. **Segunda opinión de IA que solo sugiere** (valor bajo hoy): los modelos locales medidos no superan a las reglas (precisión 0,95 con cobertura 0,41; embeddings 0,88).
5. **Quitar el cuello de botella de la ejecución en serie** (valor medio): las empresas se leen una tras otra con pausas (15 min por turno). Con límites por plataforma se pueden leer varias plataformas en paralelo.
6. **Observabilidad** (valor alto, riesgo nulo): ya hay embudo con muestras, «rinde poco», cola de sospechosas y panel «Qué descartamos hoy». Falta un aviso (correo o Discord) cuando el cron sale en rojo o una fuente lleva 24 h sin leer.
7. **Sin cambios de plataforma por ahora**: colas o workers pagos no se justifican con 7.000 ofertas y la regla de costo cero.

## Pruebas de estrés (cómo se hacen)
- **En proceso, con base de pruebas** (rápidas, en `pnpm test`): `tests/ingest-db-stress.test.ts` (1.200 ofertas ×3 lecturas, lecturas simultáneas, cierres, freno de cierre masivo, mejor fuente) y `tests/ingest-stress.test.ts` (20.000 ofertas hostiles, expresiones regulares, páginas rotas).
- **Contra el servidor local** (`scripts/qa/stress-share.mjs`): importación por enlace (`/api/share`): entradas hostiles (nunca 5xx), tope de 40 por minuto por IP (40 pasan, el resto 429), latencia con 60 peticiones a la vez y que una misma oferta no se duplique. Resultado de hoy: 21 entradas hostiles → solo 400/422, nunca 500; ráfaga de 60 → 40 × 422 (sitio de prueba sin oferta) y 20 × 429; p50 ≈ 4,9 s y p95 ≈ 6,3 s con 60 simultáneas (cada una sale a internet).
- **Fuente real** (`scripts/qa/audit-source.mjs`, `--force --only=`): lectura forzada de una fuente y revisión del embudo.
