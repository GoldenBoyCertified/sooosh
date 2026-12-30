# Diagnóstico de ingesta de ofertas — 30-dic-2026

Todo número de este documento sale de una consulta o un script del 30-dic-2026 (Supabase `Sooosh`, sitemaps públicos). Lo que es opinión va marcado «Propuesta».

## 1. Qué hay hoy

| Cifra | Valor |
|---|---|
| Ofertas activas | 4.816 (4.647 al inicio del día; las de Magneto/Chiletrabajos se sumaron) |
| Todas son de tecnología | sí: las familias no técnicas tienen 0 activas (decisión del 19-dic) |
| Fuentes | 7 portales, 3 remotas, Get on Board, 394 tableros de empresas (11 plataformas) |
| Frecuencia | `pg_cron` `17 */6` → 4 corridas al día (docs decían «cada 3 h») |
| Entran por día (tech) | 30–290; el 29-dic: 131 en total, **32 visibles desde Colombia** |
| Tandas | casi todo entra a las 7 a. m. y 7 p. m. (hora Bogotá) |

## 2. Cómo funciona el flujo (de la fuente a la pantalla)

1. `pg_cron` (Supabase) → `trigger_sync_workflow()` → `workflow_dispatch` de `sync.yml` con un token en Vault.
2. Fase `fetch`: cada fuente tiene su cadencia. Portales: leen el **sitemap**, eligen candidatos nuevos (máx. 100 por corrida, pausa de 1,2 s por página) y abren cada oferta (JSON-LD `JobPosting`). Empresas: API del ATS.
3. `externalToDraft`: región (`SERVED_CODES`), portugués (descarta), familia de cargo (`classifyRole`), idioma, años, habilidades, salario.
4. Filtro de alcance: solo `isTechFamily`. Lo demás se descarta (o se guarda cerrado en las fuentes de `REMEMBER_SKIPPED`).
5. `ingest`: dedupe por `dedupe_key` (cargo+empresa+país), cierra lo que desaparece de fuentes completas.
6. Fases `track`, `verify` (800 enlaces por corrida), `alerts`, `vectors` (bge-m3), `enrich` (IA local en el runner).
7. Pantalla: `searchJobs` filtra `status=activa`, vigencia, región, `is_tech`, y colapsa repetidas.

## 3. Hallazgos (por gravedad)

### P0 — ya corregidos el 30-dic
- Una oferta con datos raros tiraba **toda** la fuente (Magneto365 y Chiletrabajos en 0 desde el 29-dic). Ver `docs/INCIDENTES.md`.
- «Revisar salud» en rojo 10 corridas por tableros que ya no existen.
- `/api/db/health` pública sin freno.

### P1 — el filtro de importación tiene huecos (no es «demasiado sensible», es **ciego a títulos colombianos de TI**)
Probado con `classifyRole` el 30-dic. Se descartan como «no tech»:

| Título | Resultado hoy | Debería |
|---|---|---|
| practicante profesional de ingeniería de sistemas | otros | tech (soporte/desarrollo, nivel practicante) |
| aprendiz ingeniero en sistema | otros | tech |
| coordinador de TI | otros | gestion-ti |
| gestor de accesos TI | otros | seguridad |
| analista de tecnología / tecnologías de la operación | otros | consultoria-ti |
| supervisor de operaciones data center | operaciones | infraestructura |
| asistente profesional de informática, ingeniero de sistemas | administración | soporte-ti |
| auxiliar de sistemas | administración | soporte-ti (en Colombia es soporte) |

En 30 días de Magneto hay 18.128 avisos; 449 pasan el filtro por título y **489 se descartan teniendo una palabra de tecnología** (la mayoría son falsos amigos correctos: «tecnólogo SST», «asesor de telecomunicaciones», «marketing digital»), pero ~10–15 % de esos son TI real (lista arriba). Es un hueco acotado, no un fallo del enfoque.

Efecto de borde: en los portales con `onlyTech` (Chile) el filtro por **título de la URL** se aplica antes de abrir la oferta; si el título no dice «sistemas/ti», la oferta ni se lee y **no se cuenta** en ningún informe. Hoy es invisible.

### P1 — la oferta real de tecnología para Colombia es pequeña
- Magneto365: sitemap de 34.466 avisos; tech por título: 60 en 7 días, 449 en 30 días (≈ 9/día). Luk: 298 en 7 días (pero casi todo Chile/México).
- Tenemos 132 activas de Magneto (todas de los últimos 30 días): la cobertura del filtro actual es razonable; **el techo lo pone el alcance «solo tecnología»**, no un bug.
- Los datos abiertos de Colombia no sirven: `datos.gov.co` solo tiene conjuntos agregados («Plan Anual de Vacantes», «Registro de requerimientos…»), no avisos individuales vigentes.
- Hay **929 empresas candidatas sin convertir** (644 descubiertas, 249 con página hallada, 36 con dominio) y solo 30 activas. Es el mayor inventario sin explotar.

### P1 — vencimiento
- 1.535 de 4.816 activas (32 %) **nunca** se han verificado (946 son de Himalayas, que es feed y cierra por ausencia).
- 1.776 no tienen `valid_through` (36 %): su vida depende de `expireStale` y de `verify`.
- Bien: ninguna activa tiene más de 45 días y ninguna verificada hace más de 7 días. Los portales (sitemap) **no cierran por ausencia** (`complete:false`), así que dependen 100 % de `verify`.

### P2 — contenido extraído incompleto
- 855 activas (18 %) sin requisitos ni responsabilidades: Magneto 96/132, Jobicy 123/258, Himalayas 177/946, Hireline 66/120, Chiletrabajos 87/938.
- Sin salario 91 %; sin nivel 35 %; sin modalidad 25 %.
- 170 sin vector (búsqueda por significado no las ve).
- Cola de IA: 35 pendientes; no es el cuello.

### P2 — operación
- Un solo disparador (`pg_cron` + `github_dispatch_token`): si el token vence, la ingesta se detiene sin aviso.
- Límite de peticiones de `/api/*` en memoria por instancia (no es cuota real con varias instancias de Vercel).
- Un cambio de formato de una fuente solo se nota por el correo de «Revisar salud», que ahora sí significa algo.
- Workday limita por IP (429): 15 tableros esperando.

## 4. Propuesta (todo costo cero)

### Ya (esta semana)
1. **Vigilante de la ingesta** (resuelve el riesgo del token): workflow `vigilante.yml` con `schedule` cada 2 h que lee `sync_runs`; si no hubo corrida exitosa en 8 h, la lanza él mismo (`gh workflow run sync.yml`) y falla para avisar. El candado de la base evita corridas dobles (esa fue la razón de quitar el `schedule`).
2. **Informe de embudo por fuente** en cada corrida: leídas → inválidas → fuera de región → portugués → no-tech → duplicadas → guardadas, guardado en `sync_runs`. Hoy lo descartado es invisible.
3. **Corregir los 8 títulos de TI** de la tabla del P1 en `classify.ts` con pruebas de falsos positivos (la lista de «falsos amigos» ya existe y se prueba).
4. **Pausar `onlyTech` por URL en Chile**: leer también títulos dudosos (sin palabra clave pero con `basis: ninguna`) hasta un tope por corrida y decidir con la oferta abierta.

### Siguiente (2 semanas)
5. **Convertir las 929 empresas candidatas** (`company_candidates`): el pipeline ya detecta ATS; priorizar las `pagina_hallada` (249). Es el camino más barato a más oferta colombiana real.
6. **Más frecuencia sin más costo**: pasar a `17 */3` (8 corridas) con presupuesto de tiempo por corrida; el consumo del plan gratis de Actions hoy es bajo (corridas de ~35 min × 4).
7. **Verificar el 32 % sin verificar**: subir `verify` a priorizar «nunca verificadas, más viejas primero» y registrar `link_checked_at` también para fuentes por feed una vez por semana.
8. **Contenido pobre**: re-encolar las 855 «pobres» a la IA del runner (qwen2.5:7b ya instalado en el workflow) por orden de visitas; para Magneto además leer el `description` completo del JSON-LD (hoy parte del texto no se divide en secciones).
9. **Límite de peticiones real**: tabla `rate_limits` en Supabase (ventana de 1 min, `insert … on conflict do update`) o regla de Firewall de Vercel; el límite en memoria queda como primera barrera.

### Después (con permiso de cada sitio, como se hizo con Buk y Magneto)
10. **elempleo.com y Computrabajo** son las dos fuentes colombianas que faltan; ambas prohíben lectura automática en sus términos: solo con autorización escrita, igual que Buk/Magneto/Infoempleo. Es una gestión de Juan, no de código.
11. **Alertas por correo de Gmail** (ya existe `/api/share/batch`) como fuente complementaria: ofertas que las propias personas reciben de LinkedIn/Computrabajo.

## 5. Cómo medir que está «perfecto»
- Corridas de `sync.yml` en verde 7 días seguidos.
- Cero fuentes con `fetched > 0` y `created = 0` por 3 corridas seguidas **sin** que haya conocidas (alerta nueva).
- % de activas verificadas en los últimos 7 días ≥ 95 %.
- % de activas con requisitos o responsabilidades ≥ 95 % (hoy 82 %).
- Ofertas visibles desde Colombia por día ≥ 40 de lunes a viernes (hoy ≈ 32 con el 29-dic como muestra).
