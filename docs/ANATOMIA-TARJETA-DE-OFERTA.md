# Análisis de la lista de ofertas y anatomías de tarjeta (28-dic-2026)

Pedido de Juan: ¿por qué siempre salen primero las que agregamos a mano?, ¿cómo optimizar la aparición de las nuevas?, ¿tarjetas menos altas y textos más pequeños? Análisis por código y base real (sin capturas, regla de Juan). Nada de esto está construido: son propuestas.

## 1. Por qué las agregadas a mano van siempre arriba
`components/jobs/job-search.tsx` pinta **primero** el bloque «Agregadas por ti» (`mineFor`, `saved-offer.tsx`) y **después** el resultado de la búsqueda. `mineFor` mete TODAS las que guardaste en los últimos 14 días, sin tope y sin mirar la fecha de publicación. Medido hoy: 19 enlaces guardados en 14 días y ninguno en los últimos 2; mientras tanto el feed trae 39 ofertas publicadas en 48 h. Resultado: la persona debe pasar ~19 tarjetas (≈ 3.600 px en móvil, ≈ 3.570 px en escritorio) antes de ver lo más reciente del feed. Con las alertas de LinkedIn (hasta 8 cada 15 min) el bloque crecerá más.

## 2. Anatomía actual y su costo en píxeles
`Tile` (`components/tile.tsx`): seis filas fijas = quién/marcas · título (2 líneas) · lugar · nivel y contrato · dato + marca · fuente y fecha.
- Escritorio (columna de lista ≈ 27 %): relleno 24 + 20 + 40 + 16 + 16 + 36 + 16 + huecos 20 = **≈ 188 px**. En una ventana de 900 px caben ~3,8 tarjetas.
- Móvil 375: las filas vacías se ocultan; mide **≈ 164–184 px**. Caben ~3 tarjetas bajo la barra.
- Desperdicio: 3 de las 6 filas son texto de 12 px casi siempre gris (lugar, nivel/contrato, fuente); el título reserva 2 líneas aunque use 1 en ~60 % de los casos (estimado, no medido); la fecha repite lo que ya dicen los separadores («Hoy», «Esta semana»).

## 3. Casos de uso que la tarjeta debe cubrir (mapa)
| Caso | Qué datos trae | Qué se pierde hoy |
|---|---|---|
| Oferta del feed completa | empresa, título, lugar, modalidad, nivel, contrato, salario, fuente, fecha | — |
| Feed sin salario | cae a experiencia en el «dato» | la fila de dato queda poco útil |
| Con encaje (CV cargado) | marca de % | compite con «Nueva» (solo 1 marca visible, el resto en hover; en móvil no hay hover) |
| Nueva (48 h) / Selección Sooosh / Fantasma | marca | idem |
| Guardada | ícono de marcador en el título | ocupa espacio del título |
| Agregada por ti (enlace, LinkedIn, alerta) | sin lugar ni nivel; «Enlace de sitio.com» ocupa la fila de lugar | fila de lugar con relleno inútil |
| Cerrada | marca roja | — |
| Con título largo | 2 líneas | — |
| Empresa / Portal / Directorio (fuentes) | otra semántica en las mismas 6 filas | obligan a una anatomía común |

## 4. Propuestas de anatomía
**A. «Compacta» (3 filas, 80 px)**
1. Título (1 línea, `text-sm font-medium`, truncado, a todo el ancho).
2. `quién · dónde` (`text-xs`, gris).
3. Dato clave a la izquierda; marca y fecha a la derecha. La fuente pasa al detalle.
Ganancia: −57 % de altura; caben 7 en 640 px (móvil) y 8 en 760 px (escritorio), contra 3 y 4 hoy. Pierde: fuente visible (queda en el detalle y como `title`).

**B. «Densa» (2 filas, 62 px)**
1. Título + fecha. 2. `empresa · lugar · salario`. Marcas como un puntito de color a la izquierda del título (nueva = acento, fantasma = rojo, selección = rosa). Caben ~12 en móvil. Pierde: nivel/contrato (viven en el filtro y el detalle) y legibilidad de las marcas.

**C. «Con avatar» (≈ 88 px)**
A la izquierda un cuadrado de 40 px con la inicial de la empresa (colores del tema, sin logos externos: pedir logos a terceros revelaría qué empresas mira la persona); a la derecha las 3 filas de A. Ayuda a escanear por empresa; cuesta 48 px de ancho (en la columna de escritorio de ≈ 330 px el título pierde ~15 %).

**D. Densidad elegible (recomendada)**
Un ajuste «Densidad de la lista»: Cómoda (hoy), Compacta (A, por defecto en móvil), Densa (B). Una sola `Tile` con una prop `density`; se guarda en el perfil como el diseño de los CV. Así no se decide por la persona.

Tamaños de texto: título `text-sm` (14 px) se mantiene (lectura); líneas secundarias `text-xs` (12 px) ya es el piso de la escala del sistema, no se baja de ahí. La ganancia viene de quitar filas, no de achicar letras.

## 5. Cómo deben aparecer las nuevas
1. **Fin del bloque fijo**: las agregadas por ti entran en la misma lista, ordenadas por fecha de publicación (o de guardado si no hay), con su marca rosa. Alternativa conservadora: máximo 3 arriba y una fila «Ver las N agregadas por ti → Guardados».
2. **«N ofertas nuevas»**: al volver a abrir la app, una píldora fija «12 nuevas desde tu última visita · Ver» que lleva al primer separador; sin reordenar la lista mientras se lee.
3. **Marca de «última visita»**: un separador «Visto hasta aquí» dentro de la lista.
4. **Marca «Nueva»** ya existe (48 h): en móvil pasa de marca a punto de color en la densidad Densa.

## 6. Escritorio vs. móvil
- Escritorio: columna de lista de 3/11 es angosta; con A el título a 2 líneas sigue cabiendo. Con B se puede pasar la lista a 4/11 sin perder detalle.
- Móvil: una columna; A o B. El deslizar-para-guardar se conserva. Objetivo táctil: toda la fila es el enlace (≥ 44 px incluso en B con relleno de 8 px).

## 7. Recomendación
1. Arreglar el orden (§5.1) YA: es un fallo de lógica, no de gusto.
2. Construir D con A como defecto en móvil y «Cómoda» en escritorio hasta que Juan decida.
3. Medir: altura real por tarjeta con una aserción de DOM en WebKit y guardarla en `docs/BENCHMARKS.md`; la revisión visual es de Juan.

## 8. Huecos y reemplazos (decidido a pedido de Juan: «no tener 1000 anatomías»)
Una sola tarjeta de huecos fijos; cada hueco toma el primer dato que exista y nunca muestra relleno:
- Quién: empresa → sitio del enlace → fuente.
- Dónde: ciudad · modalidad → modalidad → país → nada.
- Dato clave: salario → nivel · contrato → experiencia → nada.
- Fecha: publicada hace… → «guardada hace…» → nada.
- Marca (una): cerrada → fantasma → encaje → selección → tuya → nueva.
Vista previa interactiva con los 6 casos: artefacto «Sooosh · Anatomías de la tarjeta de oferta».
