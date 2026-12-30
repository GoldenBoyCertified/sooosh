# Principios de UX para reducir la carga cognitiva (Juan, 30-dic-2026)

Se lee ANTES de diseñar o rediseñar cualquier pantalla. No es teoría: cada principio termina en una regla que se aplica y se puede comprobar.

## Qué es la carga cognitiva
Es el esfuerzo mental que le cuesta a una persona entender una pantalla y decidir qué hacer. Cada elemento extra (un campo, un botón, un texto, un ícono, una opción) le quita atención a lo importante. La memoria de trabajo es corta: no se trata de «contar 7 elementos» (esa lectura de la ley de Miller es débil), sino de **agrupar** lo que va junto y **mostrar poco a la vez**.

## Los principios y la regla que dejan
| Principio | Qué dice | Regla en Sooosh |
|---|---|---|
| **Ley de Hick** | El tiempo para decidir crece con el número de opciones. | Una pantalla muestra pocas opciones a la vez. Lo secundario va detrás de una fila o un drawer. Ajustes: ≤ 6 grupos y ≤ 12 filas. |
| **Agrupar (chunking, proximidad)** | Lo relacionado se junta y se separa de lo demás con espacio, no con líneas. | Grupos con título grande y una descripción; 40 px entre grupos, 8–16 px dentro de un grupo. |
| **Divulgación progresiva** | Mostrar primero lo esencial y el detalle solo cuando se pide. | Filas plegables con una línea de resumen; hojas (drawers) para el detalle. Nunca esconder cuánto trabajo falta (el resumen dice «Falta tu nombre»). |
| **Jerarquía visual** | El ojo debe saber qué leer primero. | Un solo título grande por bloque; el resto, jerarquía por tamaño y peso, no por color ni íconos. |
| **Valores por defecto inteligentes** | Menos decisiones si ya viene resuelto. | Precargar lo que se sabe (país, cargos); mostrar los ajustes avanzados solo si se piden. |
| **Consistencia** | Lo parecido se ve y se comporta igual. | Un solo patrón de drawer, de lista, de sección y de gutter (ver abajo). Se REUTILIZA el componente; no se reinventa por pantalla. |
| **Minimalismo** | Cada elemento paga su lugar. | Antes de agregar: ¿qué pierde la persona si no está? Si nada, no va. |
| **Ley de Fitts** | Lo que se toca debe ser grande y estar a mano. | Objetivos ≥ 48 px; las acciones principales al alcance del pulgar (abajo en móvil). |

Fuentes consultadas: [Laws of UX · Hick](https://lawsofux.com/hicks-law/), [LogRocket · ley de Miller](https://blog.logrocket.com/ux-design/millers-law-ux-design), [Smashing · reducir la sobrecarga cognitiva](https://www.smashingmagazine.com/2016/09/reducing-cognitive-overload-for-a-better-user-experience/), [guías de Ajustes de Android](https://source.android.com/docs/core/settings/settings-guidelines) (agrupar con título, más de 10–15 elementos por pantalla abruma, lo poco usado va detrás de «avanzado») y [NN/g · bottom sheet](https://www.nngroup.com/articles/bottom-sheet/) (la hoja inferior lleva su asa para arrastrar y se cierra con «atrás»).

## Cómo se distribuye una pantalla (receta)
1. **Una sola tarea por pantalla.** Si hay dos, son dos pantallas (o una fila que abre un drawer).
2. **Orden por frecuencia de uso**, no por orden de construcción: lo diario arriba, lo de una sola vez o destructivo al final y detrás de una fila.
3. **Un margen lateral único (gutter) de 16 px (`px-4`)** en TODA pantalla móvil: lo que va en el borde (títulos, listas planas, tarjetas, campos) arranca en el mismo x. Una pantalla no inventa otro margen. Las tarjetas con fondo llevan su propio relleno por dentro, sin sumar otro por fuera.
4. **Espacios:** 8 px entre elementos de un mismo bloque, 16 px entre un título y su contenido, 40 px entre secciones.
5. **Títulos:** el título de toda sección, de toda hoja y de toda pantalla usa el MISMO tamaño grande que la barra de títulos (`text-4xl font-semibold tracking-tight`), con una descripción de una línea (`text-base text-muted-foreground`).

## Anatomía única de un drawer (hoja)
De arriba abajo, siempre igual:
1. **Asa de arrastre** (`DrawerSwipeHandle`, la pone `DrawerContent` sola en las hojas inferiores; ninguna hoja dibuja la suya).
2. **Zona con scroll** (`DrawerBody`): `px-4 pt-6 pb-6`, 40 px entre bloques, sin barra de scroll (`no-scrollbar`), sin scroll horizontal, todo a la izquierda.
3. Dentro: **título grande + descripción** (`DrawerHeader`, `p-0`), y luego los bloques. Cada bloque con sección → `ListGroup` (título grande + descripción) o un campo con su etiqueta.
4. **Pie fijo** (`DrawerFooter`) solo si hay acciones (Guardar, Aplicar); `px-4 pb-6`.
5. Mucho contenido: se parte en bloques con título (nunca una pared de campos); lo que se usa poco va en una fila plegable.

## Navegación
Todo lo que sea «ver más», «configurar» o «editar» se abre en un **drawer** y no sale de la pantalla en la que está la persona (así «volver» siempre devuelve al mismo sitio). Solo va a una **URL propia** lo que Juan decide: hoy, lo que se comparte por enlace (detalle de una oferta) y las pantallas de entrada (login, registro).
