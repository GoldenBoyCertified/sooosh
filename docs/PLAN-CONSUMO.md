# Plan de consumo (Supabase y Vercel, planes gratis) — 19-dic-2026

## Medición (Supabase, proyecto Sooosh)
| Recurso | Límite free | Uso | Nota |
|---|---|---|---|
| Egress | 5 GB / ciclo | 5,66 GB al 11-dic (excedido) | Causa: `ingest` bajaba ~10.000 claves por fuente (79,6 M filas). Corregido el 11-dic (c2d25bd); la consulta ya no suma llamadas |
| Base de datos | 500 MB | 271 MB | `jobs` 250 MB: TOAST 201 MB (embeddings 101 MB + offer 36 MB + ~64 MB de basura), heap 36 MB, índices 14 MB |
| Usuarios activos | 50.000 | 9 | sin riesgo |
| Archivos / logs | 1 GB | ~0 | sin riesgo |

Crecimiento: `jobs` pasó de 19,5 k a 26 k filas en 8 días (+5.223 nuevas en 7 días); 5.957 están cerradas.
GitHub Actions: repo público → minutos ilimitados (la sync dura 3–90 min, 4 veces al día).
Vercel: despliegues `[publicar]` desde el 19-nov: 133 (picos de 33/día el 1-dic; desde el 8-dic, 1–8/día). El conector de Vercel no tiene permiso sobre el proyecto `sooosh`: el uso real (ancho de banda, funciones, minutos de build) se lee en Vercel → Settings → Usage.

## Plan
1. **Egress (hecho):** ingesta con consultas por bloques; cron cada 6 h (0040). Verificar barras diarias del 12-dic en adelante (< 50 MB/día).
2. **Cerradas:** se borran a los 30 días (hecho, 996f264). Valorar bajar a 14 días.
3. **Embeddings (101 MB, el mayor ocupante):** (a) quitar el vector a las cerradas (−23 MB y no se usa en la búsqueda); (b) pasar a `halfvec` (−50 %); (c) no vectorizar fuentes que nadie busca.
4. **Basura de TOAST (~64 MB):** `VACUUM FULL jobs` una vez (bloquea la tabla unos segundos; en horario sin sync) y evitar reescribir `offer` cuando no cambió (`setWhere` en el upsert) para que no vuelva a crecer.
5. **Tope de ofertas por fuente / antigüedad** (p. ej. no guardar ofertas con más de 45 días de publicadas).
6. **Vercel:** mantener `[publicar]` solo una vez por entrega (ya); revisar `maxDuration = 300` en rutas de IA (en producción no hay IA local); caché en rutas de lectura.
7. **Vigilancia:** revisar Supabase Usage y Vercel Usage cada lunes; alarma si el egress pasa de 150 MB/día.

## Resultado (19-dic-2026) — ejecutado
- Egress diario: 400–500 MB → ~15 MB. Ciclo nuevo: 0,015 GB de 5.
- Base de datos: 371 MB → 137 MB (migraciones 0040, 0041, 0042 aplicadas + VACUUM FULL).
- Reglas permanentes en la sincronización: ingesta por bloques, cron cada 6 h, sin índice HNSW, vectores `halfvec`, cerradas borradas a los 14 días, sin ofertas de más de 45 días, `offer` no se reescribe si no cambió.
- Vercel (Hobby): 3,03 GB de 100 GB de transferencia; sin riesgo.
- Vigilancia: cada lunes, Supabase Usage y Vercel Usage; alerta si el egress diario pasa de 150 MB o la base de 300 MB.
