# Calidad de las ofertas: el embudo (31-dic-2026)

Objetivo (Juan): una base **nutrida y de valor**, no un número grande de ofertas malas. Este documento fija los criterios con datos medidos (`node --env-file-if-exists=.env.local scripts/qa/quality-report.mjs`) y separa lo que se puede **quitar** de lo que solo debe **bajar** en el orden. Nada de esto está activado: son propuestas para decidir.

## Radiografía de hoy (6.941 ofertas activas)
| Señal | Cuántas | Lectura |
|---|---|---|
| Publicadas hace más de 40 días | 2.365 (34 %) | **2.149 siguen publicadas** (la fuente las lista hoy); solo 214 no se ven hace 3 días |
| Más de 90 días | 1.201 | casi todas en tableros de empresas (Greenhouse 1.140 > 40 d, Recruitee 242, Ashby 224, Lever 212) |
| Casi vacías (< 200 caracteres, sin requisitos, sin responsabilidades y sin habilidades) | 52 | basura clara |
| Delgadas (< 400 caracteres y sin requisitos ni responsabilidades) | 174 | dudosas |
| Sin empresa | 5 | casi nada |
| Sin país | 1.076 (15 %) | no entran bien en los filtros por región |
| Título de menos de 10 caracteres | 46 | **son válidos** («Tech Lead», «UX Writer», «Pentester»): NO es criterio |

## Lo que NO conviene hacer
- **Quitar por «más de 40 días» solo.** El 91 % de esas ofertas sigue abierto en la empresa. Una vacante de un tablero que lleva 3 meses publicada puede ser real (cargos difíciles de llenar) o un «siempre contratando». La edad sola mezcla las dos.
- **Quitar por título corto.** Los títulos cortos del sector son normales.
- **Borrar.** Todo lo que se aparte se **oculta con motivo** y se puede recuperar («Era válida» ya existe en Administración → «Qué descartamos hoy»).

## El embudo propuesto (de lo más seguro a lo más discutible)
1. **Alcance** (ya existe): clasificador de cargo, región, idioma, 45 días en portales.
2. **Vigencia** (ya existe + ajuste): cierra lo que la fuente ya no lista; la fase `verify` revisa enlaces. *Ajuste propuesto:* una oferta de portal que no se ve hace 3 días y tiene más de 40 días sale (214 hoy), sin esperar a la regla de los 10 días.
3. **Contenido mínimo** (nuevo, **ocultar**): sin descripción útil = menos de 200 caracteres **y** sin requisitos, responsabilidades ni habilidades. Hoy 52. Se guardan con estado `oculta` y motivo «sin contenido», no se borran.
4. **Confianza** (nuevo, **bajar, no quitar**): «oferta fantasma» ya tiene `assessGhost`; se propone que `probable` baje al fondo de su tramo y que lo antiguo de tablero (> 90 días) vaya detrás de lo reciente. Ya ocurre en parte porque el feed va por fecha.
5. **Duplicado** (ya existe): clave título+empresa+país y mejor fuente conservada en la misma fila.
6. **Utilidad para la persona** (ya existe en parte): las de sus cargos de interés van primero; falta usar el encaje con el CV como desempate.

## Puntaje de calidad (opcional, siguiente paso)
En vez de reglas sueltas, un número 0–100 calculado al guardar (`jobs.quality`): +descripción larga, +requisitos/responsabilidades, +salario, +habilidades, +empresa conocida, +país, −fantasma, −antigüedad sin confirmar. Se usa para ordenar dentro del tramo y para un umbral de ocultar (p. ej. < 25). Ventaja: un solo lugar para ajustar, y el panel «Qué descartamos hoy» puede mostrar el motivo.

## Decisiones que necesito de Juan
- ¿Oculto las **52 casi vacías** y las **214 antiguas no vistas**? (reversible)
- ¿Quieres un filtro «Incluir antiguas (> 90 días)» apagado por defecto en el buscador?
- ¿Hacemos el puntaje de calidad (cambio de base de datos + ingesta)?
