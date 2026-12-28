# Hallazgos de la auditoría QA (22-dic-2026)

Gravedad: **alta** (rompe una función o expone datos), **media** (se ve o se siente mal), **baja** (pulido). Estado: ✔ corregido y con prueba · ◐ pendiente · ✎ decisión de Juan.

## Seguridad
Resultado: más de 1.000 comprobaciones de acceso y aislamiento, **sin fugas entre cuentas ni rutas abiertas**. Lo que se probó y salió bien: todas las rutas `/api/*` no públicas devuelven 401 sin sesión con cualquier método; las rutas de administración rechazan a una cuenta normal; ninguna ruta devuelve 500 ni trazas con cuerpos vacíos, rotos, enormes o de tipo equivocado; cuenta B no ve ni modifica categorías, ofertas, alertas, avisos, CV ni historias de la cuenta A; la clave `sk_` del Atajo no abre el MCP ni al revés; una clave anulada o reemplazada deja de valer al instante; los 19 enlaces hacia `localhost`, IPs privadas, metadatos de la nube, `file://`, `gopher://` y `user:pass@` se rechazan; los límites de peticiones se activan en `/api/mcp`, `/api/share` y `/api/discord`; ningún secreto de `.env.local` está en el repositorio, en su historia ni en el paquete del navegador; no hay redirecciones abiertas en `/auth/callback` ni `/login`.

| # | Gravedad | Hallazgo | Estado |
|---|---|---|---|
| S1 | baja | `/api/link` con `javascript:alert(1)` devolvía **500** («No pudimos revisar ese enlace») en vez de un error de la persona. Ahora responde 422 «Ese enlace no es válido.» | ✔ |
| S2 | media | La política de seguridad de contenido solo limita marcos, base y objetos; **no limita `script-src`**. Un fallo de XSS futuro no tendría freno. Hacerlo bien exige *nonces* con Next (cada página dinámica) y probar toda la app | ◐ |
| S3 | baja | Crear dos categorías iguales a la vez (doble envío rápido) pasa la comprobación y la base la rechaza por el índice único; la persona ve «error» genérico en vez de «ya existe». No duplica nada | ◐ |

## Lógica y funciones
| # | Gravedad | Hallazgo | Estado |
|---|---|---|---|
| L1 | **alta** | El menú **«Mover»** de cada oferta guardada lanzaba el error de Base UI «MenuGroupContext is missing» (la etiqueta «Mover a» estaba fuera de un grupo). En producción rompe el menú | ✔ |
| L2 | **alta** | El panel de detalle de escritorio de una oferta guardada mostraba **«No se pudieron leer tus ofertas.»** y no abría si sus datos guardados estaban incompletos (p. ej. creados con una versión vieja). Ahora se abre con título, empresa y texto | ✔ |
| L3 | media | Cada pantalla pide 8–16 veces a `/api` al cargar (en desarrollo el doble). El límite es 300 por minuto: con ~35 cambios de pantalla por minuto una persona activa recibiría 429. No es un fallo hoy, pero deja poco margen | ◐ (vigilar) |

Comprobado y correcto: crear, duplicar (sin importar mayúsculas), vaciar, nombre largo (se corta a 40), HTML en el nombre (se muestra como texto), emoji, doble clic, mover, nota (se guarda tal cual y sobrevive a recargar), quitar, crear alerta con filtros (se guardan exactos), «Crear alerta» desactivado sin condiciones.

## Diseño y experiencia (medido en WebKit a 375, 768 y 1280 px)
| # | Gravedad | Hallazgo | Estado |
|---|---|---|---|
| D1 | media | **Avisos de la app (Sonner)**: título y descripción de 13 px (fuera de la escala) y botones «Mantener», «Ahora no» y «Deshacer» de **24 px** de alto: imposibles de tocar bien en el móvil | ✔ |
| D2 | media | **Desplegables compactos** (`CompactSelect`) medían 32 px en el móvil: la regla `pointer-coarse:h-11` perdía contra `data-[size=default]:h-8` por especificidad. El test solo leía el texto de la clase, no la medida | ✔ |
| D3 | media | **Campos** (`Input`, `NativeSelect`, `InputGroup`) de 32–36 px con el dedo: ahora 44 px con puntero táctil | ✔ |
| D4 | media | **Pestañas de Notificaciones** (y 4 pestañas más: importar oferta, exportar, ATS) usaban el `TabsList` suelto de shadcn: 25 px de alto, con borde, distinto al resto. Ahora `PillTabs` | ✔ |
| D5 | baja | Botón de quitar de las fichas (`chips-input`): 16×16 px. Área de toque ampliada a 44 px con el dedo | ✔ |
| D6 | baja | El logo «Sooosh» (cabecera móvil, detalle de oferta, inicio): 20 px de alto. Área de toque ampliada | ✔ |
| D7 | baja | «Ver publicación original» (enlace suelto de 16 px) y los pasos de 20×20 de la portada `/` no son objetivos de 44 px | ◐ |

Falsos positivos descartados (no son fallos): los `h1` y enlaces «Saltar al contenido» con `sr-only`; el `-ml-2`/`-ml-2.5` de la flecha de volver (es a propósito); los `input` ocultos de Base UI (`aria-hidden`).

## 28-dic-2026 · cierre de la auditoría general
- **807 ofertas activas sin país**: no es un fallo. 559 son remotas del mundo (remoteok/himalayas/jobicy), 91 de Get on Board y ~150 de tableros de empresas que no declaran lugar; se muestran como «remoto / sin país».
- **S3 (crear dos veces la misma categoría)**: corregido. `createCollection`/`renameCollection` tratan el choque con el índice único (23505) como «ya existe». Prueba en `tests/collections.test.ts`.
- **«Ver publicación original»** ya mide 44 px en pantallas táctiles.
- **S2 (CSP sin `script-src`)**: se deja abierto a propósito. Un `script-src` con nonces exige cambiar `proxy.ts` y el render de todas las páginas; sin poder probarlo en producción (no se arranca otro servidor) un error dejaría la app en blanco. Se hace en una tarea aparte con prueba en WebKit.
- **Pegar con un toque**: el botón ahora dice «Pegar» (antes solo un ícono de 24 px). Se descartó leer el portapapeles al abrir la app: iOS muestra el aviso «Pegar» cada vez y es invasivo.
- **Directorio**: la búsqueda entiende el nombre del país («Colombia»), no solo su código.
