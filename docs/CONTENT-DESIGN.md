# Content design: textos de ayuda en la interfaz (Juan, 3-dic-2026)

Un texto de ayuda se escribe según el espacio que hay, no según lo que se podría explicar. Los párrafos largos en un panel angosto no los lee nadie y empujan los controles fuera de la vista.

## Presupuesto por contexto
| Dónde | Máximo | Ejemplo |
|---|---|---|
| Fila de ajuste (nombre + desplegable, panel de 384 px) | **60 caracteres**, una sola idea | «Cabe más; baja la afinidad ATS.» |
| Descripción de un título de sección | 90 caracteres | «Cada cambio se ve al instante.» |
| Aviso de riesgo (ATS, pérdida de datos) | 1 frase, 90 caracteres | «Línea gris clara; baja un poco la afinidad ATS.» |
| Pantalla ancha, con espacio libre | hasta 2 frases | — |

## Reglas
1. **Primero el espacio, luego el texto.** Antes de escribir, mira el ancho del contenedor y cuántas líneas caben (≈ 25 caracteres por línea en la columna de una fila de ajuste).
2. **Una idea por texto.** Qué hace o qué cuesta, no las dos con historia.
3. **El riesgo se dice corto y primero** («baja la afinidad ATS»); la explicación larga va a `docs/`, no a la pantalla.
4. **No repitas lo que ya se ve** (el valor elegido, el nombre del ajuste, la dependencia obvia).
5. **Sin «Ojo:», sin paréntesis largos, sin enumerar excepciones.** Si hace falta una excepción, es otro texto, mostrado solo cuando aplica.
6. «El de siempre» basta para la opción por defecto.

Una prueba (`tests/content-design.test.ts`) falla si una descripción de opción de diseño pasa de 60 caracteres.

## Nombres de secciones y filas (Juan, 30-dic-2026)
- **El nombre dice qué es, en términos que un profesional reconoce**: «Perfil», «CV», «Conexiones», «Cuenta»; nunca pronombres sueltos («Tú», «Tu») ni frases poéticas.
- **Título: 1–3 palabras** (≤ 28 caracteres). **Descripción: una idea, ≤ 45 caracteres en filas de Ajustes**, sin punto de más y sin «puedes…/te…» cuando basta un sustantivo («Estilo del PDF y del Word.»).
- Sustantivo para lo que se configura («Plantilla del CV»), verbo en infinitivo o imperativo solo para acciones («Completa tu perfil»).
- Un mismo concepto tiene UN nombre en toda la app (no «Avisos» aquí y «Notificaciones» allá para lo mismo; «Avisos» = pestaña de alertas dentro de la app, «Notificaciones push» = avisos del dispositivo).
- Ajustes: Perfil · CV · Conexiones · Notificaciones · Cuenta · Administración.
