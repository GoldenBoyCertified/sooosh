# Investigación ATS 2 (3-dic-2026): qué dicen las fuentes y qué ajustes se pueden proponer

Complementa `docs/CONOCIMIENTO-ATS.md` (que se apoyaba en blogs de creadores de CV). Aquí se busca **más cerca de la fuente**. Cada hecho lleva su nivel: **P** = documentación oficial de un ATS; **I** = institución (universidad, gobierno); **E** = estudio con método; **B** = blog o vendedor de herramientas (opinión, no norma). Lo que no se pudo leer o verificar se dice.

## 1. Lo que dicen los propios ATS (P)
- **Greenhouse** (ayuda, act. 30-nov-2026): no lee CV de más de **2,5 MB**; falla con letras separadas por espacios, gráficos/fotos/WordArt, CV subido como imagen, tablas y encabezados/pies complejos, **nombre y contacto dentro de encabezado, pie o cuadro de texto**, columnas, **secciones sin títulos claros**, y **cargos incompletos** («Sr. Account Exec» en vez de «Senior Account Executive»). Pide nombres de empresa con su sufijo (Inc., LLC…). Si falla, la persona de selección teclea los datos a mano.
- **Greenhouse** (ayuda, act. 19-ago-2026): causas de importación fallida: poca información, tipo de archivo no estándar, caracteres que el lector no reconoce.
- **Workday** (guía de administración, act. 23-jun-2023): el lector rellena campos del perfil; **no rellena Idiomas ni Habilidades**; el resultado «varía con el diseño» y recomienda CV sin imágenes. Hay una alerta de 2025 de lectura caída en sitios de empleo, resuelta.
- **Bullhorn** (ayuda, oct-2026): acepta PDF, Word, RTF, TXT, HTML; usa Textkernel (admite español), ya lee columnas. Extrae: nombre, empresa actual, cargo, correo, teléfonos con código de país, dirección, habilidades, resumen, educación e historial laboral.
- **Lever**: según un resultado de búsqueda, acepta Word, PDF, RTF, HTML y OpenOffice y **no lee imágenes**; su página no cargó para leerla entera (**no verificado**).
- **No encontrado**: documentación oficial de iCIMS, Taleo, SmartRecruiters (solo un glosario) ni de Textkernel/Affinda/Sovren.

## 2. Instituciones (I)
- **MIT CAPD**: el ATS «puede tener problemas con tablas, columnas, gráficos e imágenes»; viñetas redondas tradicionales; palabras clave de la oferta de forma natural; 1–2 páginas; márgenes de al menos 0,5 in (idealmente 0,75); no encoger la fuente; orden cronológico inverso, «present» para el cargo actual, fechas con mes y año; empezar con verbo de acción; sin primera persona; sin horas trabajadas.
- **Harvard (Career Services)** y **MIT CommLab**: quitar «responsible for» y «duties include» por verbos de acción; la voz pasiva es un error frecuente; una página salvo mucha experiencia; las normas varían por país.
- **USAJOBS (gobierno de EE. UU.)**: exige mes/año de inicio y fin y **horas por semana**, y máximo **2 páginas**; la página oficial no se pudo leer (redirigió a otro dominio); datos de agencias que la citan.

## 3. Estudios con método (E)
- **TheLadders, seguimiento ocular** (2012, 30 reclutadores; repetido en 2018: 7,4 s): ~80 % del tiempo en nombre, cargo y empresa actual y anterior, fechas y educación. Diseños simples, secciones claras y títulos en negrita rinden mejor; columnas y líneas largas, peor. Límite: muestra pequeña y empresa que vende servicios.
- **Harvard Business School + Accenture, «Hidden Workers» (2021)**: filtros automáticos «negativos» (p. ej. sin título) dejan fuera a gente cualificada; se estiman 27 M de personas en EE. UU.
- **Bertrand y Mullainathan (2004) y Deming et al. (2016)**: el contenido del CV (nombre, institución) cambia las llamadas; **no hay un estudio con método que pruebe que cuantificar logros suba las llamadas**. La cifra «40 % más» circula sin fuente verificable.

## 4. Cómo se comporta el ATS en la práctica (B, con cautela)
- Encuesta de Enhancv a 25 reclutadores (2025): 23 dijeron que su ATS **no rechaza solo por formato o palabras clave**; el rechazo automático ocurre sobre todo por **preguntas de filtro** y requisitos duros. Muestra muy pequeña y de un vendedor.
- Los reclutadores **sí buscan por palabras clave** (cifra de Jobscan, vendedor: 76 %), así que el término exacto del cargo y de las herramientas importa para ser encontrado.
- La emparejación moderna mezcla términos exactos, sinónimos y ontologías de habilidades (ESCO, patentes y artículos); **los pesos de cada ATS no son públicos**.
- Un lector típico (varias fuentes B): extrae texto, detecta secciones por título, y deduce **cargo y empresa por su posición respecto a la fecha**; las fechas en formatos mezclados son un caso difícil. Un lector de código abierto (OpenResume) reconoce un título de sección si es una sola línea, en negrita y con un nombre conocido.
- Por país: en Alemania la foto y la fecha de nacimiento siguen siendo costumbre en empleadores tradicionales, no obligatorias (ley AGG); Europass es discutido para ATS por sus tablas. En Latinoamérica solo hay guías de blogs (sin Computrabajo ni normas de datos personales).

## 5. Conclusión para el producto
1. **El formato lo vale todo en ser leído, el contenido en ser elegido.** Un ATS bien configurado no te «rechaza» por formato; un mal lector pierde tus datos (cargo, empresa, fechas) si el diseño los esconde. Por eso la optimización honesta es **hacer el CV legible y buscable**, no «subir un puntaje».
2. **Muchos CV ya están casi bien** (como el de Juan). Por eso el resultado se parece al original: no hay mucho que cambiar sin inventar. Para que la persona *perciba* la diferencia hay que **mostrar el original REAL** (el archivo que subió) frente al optimizado, y listar cada arreglo.
3. Lo que se puede arreglar **sin inventar nada** y con respaldo de fuentes (P/I): ver el catálogo.

## 6. Catálogo de ajustes que se pueden proponer (cada uno: aceptar o rechazar)
| # | Ajuste | Por qué (fuente) | Qué mejora |
|---|---|---|---|
| 1 | Sacar nombre/contacto de un encabezado, pie o cuadro | Greenhouse (P) | Que el lector encuentre tus datos |
| 2 | Pasar de 2+ columnas a una | Greenhouse, MIT, Workable (P/I/B) | Orden de lectura y fechas bien asociadas |
| 3 | Quitar tablas, imágenes, íconos, barras de nivel | Greenhouse, MIT, Workday (P/I) | Que no se pierda texto |
| 4 | Poner títulos de sección estándar | Greenhouse (P), OpenResume (B) | Que cada sección se reconozca |
| 5 | Escribir el cargo completo (sin «Sr.», «Jr.») | Greenhouse (P) | Ser encontrado por el cargo |
| 6 | Un solo formato de fecha, mes y año | MIT (I), blogs | Fechas bien leídas |
| 7 | «Cargo — Empresa | fechas» en cada puesto | Cómo el lector asocia cargo, empresa y fecha (B) | Historial bien armado |
| 8 | Reordenar de más reciente a más antiguo | MIT, USAJOBS (I) | Orden esperado |
| 9 | Pasar de 3 páginas a 2 | MIT, USAJOBS (I) | Lectura rápida del reclutador (E, 2018) |
| 10 | Cambiar «responsable de…» por un verbo de acción (**se propone el texto; tú decides**) | Harvard, MIT (I) | Claridad; no cambia tus hechos |
| 11 | Quitar la primera persona y los puntos raros de viñeta | MIT (I) | Lectura limpia |
| 12 | Quitar foto y datos sensibles | Greenhouse (P: fotos fallan); AGG (Alemania) | Sin errores ni sesgo |
| 13 | Agregar resumen si falta, o acortarlo (IA local, **el texto lo apruebas tú**) | MIT, blogs | Primera lectura rápida |
| 14 | Ordenar las habilidades por grupos y quitar duplicados | Workday no las lee solo (P) → que estén también en la experiencia | Ser encontrado por habilidad |
| 15 | (Solo con oferta) Usar el término exacto de la oferta cuando ya lo dices con otras palabras | Jobscan (B), emparejación (B) | Ser encontrado; **nunca** agregar lo que no hiciste |

## 7. Lo que NO se puede prometer
- Que un cambio suba las llamadas o pase un ATS concreto: no hay estudio ni documentación oficial que lo pruebe.
- Cifras de «porcentaje de CV rechazados por ATS»: sin fuente verificable.
- Reglas de Taleo, iCIMS, SmartRecruiters y Workday más allá de lo citado.

## 8. Fuentes
Greenhouse Support (2 artículos), Workday Administrator Guide, Bullhorn KB, Lever Help Center (solo resumen de búsqueda), MIT CAPD, Harvard FAS Career Services, MIT CommLab, USAJOBS (vía resumen de búsqueda), HBS/Accenture «Hidden Workers» (vía prensa de Harvard y WEF), TheLadders (vía prensa y artículos; el PDF dio 404), Bertrand y Mullainathan, Deming et al., Enhancv (encuesta), Jobscan (cifra citada por terceros), OpenResume. Las URL están en el historial de la sesión de esta fecha.
