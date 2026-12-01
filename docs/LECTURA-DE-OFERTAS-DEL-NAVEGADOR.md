# Leer una oferta (o una página) desde el navegador de la persona

Estado: funcionando con Indeed (Juan, 1-dic-2026). Código: `lib/offer/bookmarklet.ts` (lo que corre en la página), `lib/offer/imported.ts` (recepción en la app), bloque «¿La oferta está en Indeed…?» en `components/steps/step-offer.tsx`, recepción en `components/wizard/wizard.tsx`. Pruebas: `tests/bookmarklet.test.tsx`.

## 1. Por qué existe
- La app lee enlaces desde el SERVIDOR (`lib/offer/fetch-url.ts`). **Indeed responde 401** (Cloudflare anti-robots) a cualquier cliente que no sea un navegador real; LinkedIn sirve su página pública de la oferta con datos estructurados (JSON-LD), por eso esa sí se lee. Iniciar sesión en el navegador no cambia nada: la sesión vive en el navegador, no en el servidor.
- No se esquiva el bloqueo (ni se simula un navegador). La oferta SÍ está cargada en la página que la persona ve: se lee ahí, **solo cuando la persona pulsa**, y todo ocurre en su navegador.

## 2. Arquitectura
1. Un **favorito** (`javascript:` arrastrable a la barra de favoritos) ejecuta `sooooshExtract(...)` sobre la página abierta.
2. El texto viaja en el **fragmento** de la dirección de la app: `https://<app>/#oferta=<base64url utf-8>&fuente=…&url=…&diag=…&v=<versión>`. El navegador NUNCA envía el fragmento a un servidor.
3. El asistente (`Shell` en `wizard.tsx`) lo lee **al crear el estado** (sin efectos secundarios), precarga el texto, va al paso «Oferta» si ya hay CV y limpia la dirección. **No analiza solo**: la persona revisa y pulsa «Analizar oferta».
4. `decodeImportHash` valida: UTF-8 válido, 200–20 000 caracteres, enlace solo http(s), fuente saneada. Cualquier página puede armar un fragmento a mano: por eso solo sirve para PRECARGAR texto.

## 3. Cómo elige qué parte de la página es la oferta (en orden)
1. **Selección** de la persona (≥ 200 caracteres): manda sobre todo.
2. **JSON-LD `JobPosting`** (título, empresa, lugar, descripción). Las páginas propias de una oferta suelen traerlo; las de «lista + detalle» (p. ej. resultados de Indeed) no.
3. **Selectores del sitio** (`BOOKMARKLET_SITES`, alineados con `SITES` de `lib/offer/extract.ts`; una prueba lo comprueba).
4. **iframes del mismo sitio**: el detalle puede vivir en uno (su texto no aparece en el de la página).
5. **Ancla por encabezados del HTML** (lo que resolvió Indeed): se busca un encabezado propio de la oferta («Descripción completa del empleo», «Job description», «Sobre el puesto»…) y se toma el contenedor MÁS GRANDE que lo rodea sin mezclarse con (a) la lista de resultados —que repite las mismas líneas por tarjeta («Postúlate rápidamente», la ciudad)— ni (b) el menú («Evaluaciones de empresa», «Iniciar sesión»…). Así entran título, empresa, sueldo y descripción.
6. **Puntaje de bloque** (sin encabezado): palabras de requisitos/funciones, viñetas, menos repeticiones por tarjeta, menos menú, lo más ajustado posible; umbral 12.
7. **Último recurso**: el contenido principal de la página; la app lo dice («No pude aislar la oferta…») y deja la nota técnica `diag`.
- **Encabezado desde la tarjeta**: en Indeed la tarjeta elegida se identifica por `data-jk` = `vjk`/`jk` de la dirección (id hexadecimal); de ahí salen título/empresa/sueldo si el detalle no los trae. El enlace de la oferta se arma como `/viewjob?jk=<id>`.
- La IA NO elige el bloque. Después, al analizar, la limpieza con el modelo local (`lib/offer/clean.ts`) quita líneas que no son de la oferta; no puede saber cuál de varias ofertas es la tuya, por eso el aislamiento va antes y es estructural.

## 4. Errores que costaron tiempo (no repetir)
- **Un favorito guarda el código del momento en que se arrastró.** Cambiar el código no actualiza los favoritos ya instalados → `BOOKMARKLET_VERSION` (sube cada vez que cambia la lectura), el favorito manda `&v=` y la app avisa si es viejo. Los favoritos de la versión 1 no traen versión.
- **El contenido de un desplegable cerrado no existe en la página** (Base UI `Collapsible`, sin `keepMounted`): un efecto al montar no encuentra el enlace. Se pone el `href` con un `ref` (`attachBookmarklet`). React además bloquea `javascript:` como `href`: se asigna con `setAttribute`.
- **El código del marcador es una cadena dentro de una plantilla de TypeScript**: las barras invertidas de las expresiones regulares van dobles (`\\s`), no pueden aparecer comillas invertidas (`) y `\n` se vuelve un salto de línea real. Truco usado: `var NL = String.fromCharCode(10)`. Comprobar siempre con `new Function(código)` (hay prueba).
- **`textContent` pega las líneas**; `innerText` las separa pero depende del navegador. `blockText` recorre los nodos con salto de línea entre bloques (también para contar repeticiones).
- **`linkedom` (pruebas) no es Safari**: no tiene `innerText` y no decodifica entidades en `textarea`; por eso hay un decodificador explícito de entidades.
- Los ids de Indeed son hexadecimales; una prueba con un id no hexadecimal no coincide con la expresión del código.
- Los términos de Indeed/LinkedIn limitan la extracción automática: aquí la dispara una persona sobre lo que ve, pero **no está revisado legalmente**; revisarlo antes de abrir Sooosh al público.

## 5. Cómo se prueba
- Páginas guardadas sintéticas (`tests/fixtures/offers/`) y una de «lista + detalle» armada en la prueba (con y sin iframe, con y sin encabezado en el detalle) con `linkedom`.
- El código COMPLETO del favorito se ejecuta con una ventana simulada (`open`, `alert`, `btoa`): comprueba el ida y vuelta con tildes y la validación de la app.
- **Lo que no se puede probar sin la página real** (no se puede abrir Indeed): los selectores/encabezados reales y si el sitio permite ejecutar el favorito. La nota técnica `diag` («ancla «…» en SECTION#…», «sin bloque claro (N bloques, mejor puntaje X)») es la pista para ajustar desde una captura de la persona.

## 6. Dónde reutilizarlo en la app (pendiente)
1. **«Desde URL» del servidor**: el mismo detector de bloque (ancla por encabezados + puntaje de bloque) mejoraría `lib/offer/extract.ts` para sitios que sirven HTML sin JSON-LD ni selector conocido.
2. **«Mis ofertas»**: guardar una oferta de cualquier sitio con un clic desde la página (mismo favorito, destino distinto).
3. **El buscador y las alertas**: abrir una oferta externa y comprobarla contra el perfil.
4. **Otras páginas**: perfil público de LinkedIn para precargar el CV, páginas de empresa. Mismo patrón (favorito → fragmento → validación → precarga), cambiando el extractor y la validación.
5. Compartir un único listado de selectores/encabezados por sitio entre servidor y favorito (hoy `BOOKMARKLET_SITES` y `SITES` están duplicados y alineados por una prueba).
- Técnica siguiente si el ancla falla en un sitio: **aprender por sitio** el selector del bloque a partir de lo que la persona selecciona una vez, guardado en el almacenamiento del propio sitio.

## 7. Lista antes de tocar el marcador
Subir `BOOKMARKLET_VERSION` · `pnpm exec vitest run tests/bookmarklet.test.tsx` · comprobar la sintaxis con `new Function` · decirle a la persona que **borre y arrastre de nuevo** el favorito · pedirle la línea «Traída desde…».

## Técnica 8 — Empresa y lugar de la cabecera, no del texto (versión 4, 1-dic-2026)
- **Problema:** el bloque que se aísla (por ancla «Descripción del cargo») empieza en el título; la empresa vive en la cabecera de la página, fuera del bloque. Sin ella, el análisis partía el título por el guion («Product Designer – Plataformas de Gestión Documental») y tomaba la segunda parte como empresa.
- **Solución:** `sooooshMeta(d, host)` lee empresa y lugar aparte (primero JSON-LD `hiringOrganization`, luego los selectores `c` y `l` de cada sitio en `BOOKMARKLET_SITES`) y los manda en el fragmento (`empresa=`, `lugar=`). La app los valida (`decodeImportHash`) y `fixImportedIdentity` (`lib/offer/imported-identity.ts`) hace que manden; sin ellos, una «empresa» que no es línea propia del texto se descarta.
- **Si un sitio cambia su página:** el selector falla, la empresa queda vacía y nada se inventa. Para un sitio nuevo, agregar `c`/`l` en `BOOKMARKLET_SITES` y una prueba.
- **Al cambiar el código del favorito, subir `BOOKMARKLET_VERSION`** (ahora 7; la 7 corrige que en una página de resultados los datos estructurados y el primer «h1» son de OTRA oferta —salió «Nubank»—: primero los selectores del sitio, y los datos estructurados solo si su título coincide con el de la oferta leída; la 6 añade el selector real de Indeed `[data-testid=vj-company-name]` (medido en la página de Juan el 1-dic-2026: un `div`, no un enlace) y el lugar como hermano siguiente; la 5 añade el respaldo por enlace `/cmp/` cerca del título y la búsqueda en iframes): la app avisa a quien tenga uno viejo.

## Técnica 9 — Destino directo del botón «Postularse» (versión 8, 1-dic-2026)
- En Indeed, `a[data-testid="viewjob-indeed-apply"]` es un enlace (`smartapply.indeed.com/.../applybyapplyablejobid?...`) con el destino del formulario. El favorito lo lee y lo manda como `postular=`.
- La app solo lo acepta si es https de `indeed.com` (`applyUrl` en `lib/offer/imported.ts`): cualquier página puede armar el fragmento. **Nunca se guarda** en la cuenta (lleva datos de la sesión y caduca); solo abre el botón «Postular en Indeed».
- Si el botón no es un enlace (otros sitios), no hay nada que leer y se usa el enlace de la oferta.
