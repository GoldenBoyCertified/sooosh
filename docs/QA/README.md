# QA de Sooosh

Auditoría del 22-dic-2026 pedida por Juan: «este es el momento de encontrar esos fallos, no cuando ya estemos más avanzados». Todo se ejecuta contra el servidor de desarrollo de Juan (puerto 3000) con usuarios `qa-…@sooosh.invalid` que **se borran siempre** al terminar (`finally`). Solo WebKit; nunca Chromium.

| Qué | Cómo se corre | Qué mira |
|---|---|---|
| Acceso por ruta | `node --env-file=.env.local scripts/qa/security-1.mjs` | Cada `/api/*` y cada página sin sesión, con una cuenta normal en rutas de administración, con basura en el cuerpo y en la dirección, redirecciones abiertas |
| Aislamiento y claves | `scripts/qa/security-2.mjs` | Una cuenta contra los datos de otra (lecturas y escrituras), claves `sk_`/`sa_`, enlaces hacia la red interna (SSRF), límites de peticiones, secretos en el repositorio, en su historia y en el paquete del navegador |
| Botones y enlaces | `scripts/qa/crawl.mjs` (`PAGES`, `WIDTHS`, `MAXCLICKS`) | Pulsa cada control de cada pantalla con datos sembrados: errores de consola, 4xx/5xx, botones sin efecto, controles sin nombre |
| Recorridos con la interfaz | `scripts/qa/flows.mjs`, `scripts/qa/flows-alerts.mjs` | Crear, mover, anotar, quitar, duplicar, doble clic; comprueba contra la base y tras recargar |
| Diseño medido | `scripts/qa/design-scan.mjs` (`WIDTHS`, `PAGES`) | Desbordes, textos recortados sin «…», letra fuera de la escala, objetivos táctiles menores de 44 px, alturas de botones |
| Apoyo | `dump.mjs`, `text.mjs`, `probe.mjs`, `unnamed.mjs`, `load-count.mjs`, `saved-err.mjs` | Ver controles, textos, medir un elemento, contar peticiones por pantalla |

Los informes generados (`docs/QA/crawl`, `docs/QA/design-scan`) no se suben al repositorio.

- Hallazgos y su estado: `HALLAZGOS.md`
- Qué hacer y qué no en la interfaz, salido de lo encontrado: `REGLAS-DE-DISENO.md`
- Pruebas que debe hacer Juan a mano: `PRUEBAS-MANUALES.md`
