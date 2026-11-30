# Investigación: OCR de CV escaneados y OCRia-nano-1 de LlamaIndex (29-nov-2026)

Pedida por Juan: optimizar nuestro motor de OCR con «OCR nano-1» de LlamaIndex. Todo lo que sigue sale de fuentes primarias leídas hoy o de mediciones propias; lo que no se pudo verificar se dice.

## 1. Qué es (fuentes primarias)
- Se llama **OCRia-nano-1** (no «OCR nano-1»). Blog oficial del 23-nov-2026 «Introducing OCRia-nano-1»; documentación y README de **LiteParse** (`github.com/run-llama/liteparse`, Apache-2.0); ficha y licencia en `huggingface.co/llamaindex/OCRia-nano-1`.
- Es un **paquete de modelos de 8,1 M de parámetros** para CPU (ONNX Runtime): detector de líneas, enrutador de alfabeto, cuatro reconocedores (latino, CJK, derecha-a-izquierda y ~17 alfabetos más) y *LayoutNet* (tablas y bloques de página). **No es un modelo independiente**: solo corre dentro de LiteParse (CLI Rust, Python, Node/napi y WebAssembly). Opcional: `lit models pull ocria-nano` (60–75 MB, verificado con sha256 fijado). Destilado de **OCRia-1** (4 B, VLM), que también se publicó como pesos abiertos (HF y Ollama), pero que necesita GPU o es muy lento en CPU.
- Cifras que declara LlamaIndex (no verificadas por nosotros salvo donde se indica): ParseBench-2 59,2 (Tesseract 48,7); 426 ms por página en un núcleo; 27,8 páginas/s en 16 vCPU.
- **OCRia-1.5** es solo de pago (LlamaParse en la nube): no encaja con la regla de costo cero ni con la de no enviar CV a servicios de terceros.

## 2. Licencia (lo más importante)
**No es código abierto en el sentido de la OSI.** `OCRia-nano-1 Model License`, basada en AI Pubs Open RAIL-M (leída completa):
- **Gratis** para investigación, evaluación y *benchmarking* (por cualquiera, incluso publicando resultados), uso personal y uso comercial de organizaciones con **< 2 M USD de ingresos y < 2 M USD de financiación total**.
- **Licencia comercial** por encima de esos umbrales.
- **Prohibido, sin importar el tamaño**: usarlo «para proveer, o como parte de, un **Competing Service**»: cualquier producto o servicio que «ofrezca lectura de documentos, OCR o extracción de texto, tablas, gráficos o campos de documentos, y que compita con LlamaParse o LlamaCloud».
- Las restricciones alcanzan también a los *Outputs* y a derivados (incluida la destilación hacia otros modelos).
- LiteParse es Apache-2.0 y no está cubierto por esta licencia; ONNX Runtime es MIT.

**Lectura para Sooosh** (no es asesoría legal): somos una organización pequeña (por debajo de los umbrales), pero **«Competing Service» es ambiguo para nosotros**: Sooosh lee CV y extrae campos de documentos (primera parte de la definición), aunque no vende lectura de documentos ni compite con LlamaParse (segunda parte). Antes de usarlo en producción hace falta **una lectura de la abogada de Juan o una confirmación escrita de LlamaIndex** (`llamaindex.ai/contact`). La **evaluación** que se hizo hoy cae en «Research Purposes».

## 3. Nuestro motor hoy
`lib/extract/index.ts`: capa de texto del PDF (`unpdf`) → si no hay, se renderiza cada página (`@napi-rs/canvas`, 2200 px) → franjas de ~800 px (`strips.ts`) → **tesseract.js** (español + inglés, 2 lectores) → `ocr-clean.ts`. Medido antes (docs/BENCHMARKS.md): ~10 s por CV, recall 96,8 %, precisión 99,5 %; débiles: enlaces y dominios, tildes en mayúsculas, «AI»→«Al», orden de lectura en dos columnas. Un modelo de visión (gemma4) **inventó contenido**: descartado.

## 4. Hallazgo previo: el OCR probablemente falla hoy en producción (Vercel)
`ocrImagesTimed` hace `mkdir data/tessdata` bajo `process.cwd()`. `data/` está en `.gitignore` (no se despliega) y en Vercel el sistema de archivos es de solo lectura salvo `/tmp`. **Simulado** con un directorio de solo lectura: `EACCES: permission denied, mkdir '.../data'` y el OCR lanza un `Error` crudo (no un `ExtractError`). **No verificado en el sistema real**: la cuenta de Vercel conectada a esta sesión no muestra el proyecto `sooosh` y no se pudieron leer sus registros. Efecto probable: un CV escaneado o una foto falla en producción. **Arreglado el mismo día** (`pickLangCache`, `lib/extract/ocr.ts`): usa `data/tessdata` si se puede escribir y, si no, `os.tmpdir()`; si ninguna sirve, lanza un `ExtractError` claro. Verificado simulando el disco de solo lectura: antes `EACCES`, ahora el OCR lee «ANDRÉS GÓMEZ — Diseñador UX» y el correo en 0,6 s. **Pendiente de verificar en producción** con un CV escaneado real (en frío descarga ~15 MB de datos de idioma desde la red en cada arranque de la función).

## 5. Medición propia (29-nov-2026)
Instalado en una carpeta aislada (`@llamaindex/liteparse@2.21.4`, `--ignore-scripts`, sin scripts de instalación; modelos 73 MB). **12 CV** de `Pruebas VC` con capa de texto (verdad = ese texto), páginas renderizadas como en la app (2200 px), una corrida por motor, Mac M4 16 GB. Métrica = la de `scripts/cv-bench.mjs` (recall y precisión de palabras).

| Motor | Recall | Precisión | Tiempo medio por CV | Tildes perdidas | Correos y enlaces hallados |
|---|---:|---:|---:|---:|---:|
| Nuestro flujo (tesseract.js + franjas + limpieza) | 97,3 % | 99,3 % | 2,9 s | 15/650 | 10/29 |
| LiteParse + Tesseract (página entera) | 93,4 % | 95,4 % | 1,8 s | 4/650 | 15/29 |
| LiteParse + OCRia-nano-1 (página entera) | 94,7 % | 96,6 % | 0,7 s | 13/650 | 27/29 |
| **OCRia-nano-1 con NUESTRAS franjas** | **99,7 %** | **99,8 %** | **0,8 s** | **7/650** | **29/29** |

- La página entera falla con una imagen de **2200 × 11163 px** (CV de diseño): 38,9 %. Con nuestras franjas pasa a 99,2 %. **La combinación útil es nuestro render + franjas + OCRia-nano como motor de reconocimiento.**
- **Prueba de estrés** (6 CV degradados: 1300 px, giro 1,3°, desenfoque, ruido, contraste bajo, JPEG calidad 35): recall 92,4 % (nuestro) vs 91,9 % (OCRia); precisión 91,2 % vs 92,4 %; tiempo 5,3 s vs 0,7 s. OCRia ≥ nuestro en 5 de 6; en el CV de diseño gigante degradado ganó el nuestro (65 % vs 56 %).

**Límites**: 12 CV, una corrida, PDF renderizados (no escaneos ni fotos reales); la degradación es simulada; el orden de lectura en dos columnas y las tablas **no se midieron**; sin transcripción manual de referencia; las cifras de LlamaIndex (ParseBench) no se reprodujeron. Los datos de los CV no salieron del equipo (solo se descargaron los modelos).

## 6. Alternativas con licencia realmente abierta (no medidas)
- **PaddleOCR PP-OCRv5** (Apache-2.0, modelos ONNX; el reconocedor latino cubre español, 84,7 % en su conjunto de 3.111 imágenes según su ficha). Hay que escribir en Node el detector + reconocedor (`onnxruntime-node`). LlamaIndex reporta PP-OCRv6 *tiny* con 58,9 en ParseBench-2 a 773 ms/página; **PP-OCRv6 no se pudo verificar** como lanzamiento oficial.
- **Indra / Surya (Datalab)**: pesos con OpenRAIL-M modificada (umbrales de 20 M / 5 M USD y cláusula de competencia con su API): mismo tipo de restricción.
- **Tesseract** (Apache-2.0): lo actual; su techo ya se midió en `ocr-tune`.

## 7. Recomendación
1. **Ya (sin depender de OCRia):** arreglar la escritura de los datos de idioma en Vercel y probar un CV escaneado en producción.
2. **Piloto de OCRia-nano con franjas y respaldo a Tesseract** (si su confianza baja o la salida es sospechosa): +2,4 puntos de recall, ~3,6× más rápido, recupera los enlaces del contacto. **Condicionado a la licencia** (§2). En Vercel hay que ver el tamaño del despliegue (binario ≈ 35 MB + modelos 73 MB, `LITEPARSE_MODEL_DIR` a una ruta empaquetada) y que **incluir los pesos en el despliegue es «Distribution» en la licencia**.
3. Si la licencia no sirve: PP-OCRv5 ONNX (1–2 días de trabajo) o seguir con Tesseract + las mejoras de limpieza.
4. **Sin OCRia-1 4B en producción** (CPU, riesgo de inventar datos, regla «nunca inventar datos del CV»).

## Piloto (29-nov-2026, rama `feat/ocr-pilot-ocria`)

- **Código:** `lib/extract/ocr-ocria.ts` + enganche en `ocrImagesTimed` (`lib/extract/ocr.ts`). Pruebas: `tests/ocr-ocria.test.ts`.
- **Apagado por defecto.** Solo se enciende con `OCR_ENGINE=ocria`. Cualquier fallo (paquete o modelos ausentes, error de lectura, menos de 20 caracteres por franja) devuelve `null` y se sigue con Tesseract: no hay ningún camino donde OCRia sea el único.
- **El paquete NO es dependencia del proyecto** (`@llamaindex/liteparse@2.21.4`, Apache-2.0): se carga con `import()` dinámico y solo donde se instala a propósito. Los modelos (licencia propia) deben estar en `~/.cache/liteparse/models/ocria-nano` (`lit models pull ocria-nano`; el paquete no deja cambiar esa ruta).
- **Verificado:** con el paquete real y el CV 01 (16 franjas) lee el nombre, el cargo y los enlaces en ≈ 4 s (≈ 0,25 s por franja).
- **Por qué no puede ir a Vercel hoy:** necesita los modelos en disco (≈ 73 MB) y un binario nativo; empaquetarlos cuenta como distribución según la licencia. El piloto corre en local o en GitHub Actions, no en las funciones de Vercel.
- **Para encenderlo en producción falta:** (1) respuesta de la licencia, (2) decidir dónde corre (hoy el OCR vive en Vercel), (3) repetir la medición con CV escaneados reales y no solo PDF renderizados.

### Decisión de licencia (Juan, 29-nov-2026)
Juan decide que los puntos de licencia **pasan**: Sooosh aún no es público, no vende lectura de documentos ni compite con LlamaParse, y está por debajo de 2 M USD de ingresos y financiación. **Reabrir esta decisión** antes de abrir Sooosh al público, si empieza a ofrecer parsing como servicio, o si supera el umbral; entonces, lectura por la abogada o permiso escrito de LlamaIndex. Quedan por resolver solo los puntos técnicos: dónde corre (no en Vercel) y la medición con escaneos reales.

### Integración en Vercel (29-nov-2026)
- `@llamaindex/liteparse@2.21.4` ahora es dependencia (versión fija). En producción (`VERCEL` definida) el motor es OCRia-nano-1; en local sigue Tesseract salvo `OCR_ENGINE=ocria`. `OCR_ENGINE=tesseract` lo apaga en Vercel sin tocar código.
- Los modelos (58 MB en Linux, con la librería de ejecución de 29 MB) **no van en el paquete**: se bajan a `/tmp/sooosh-ocria-home/.cache/liteparse/models` en el primer uso de cada instancia (`HOME` se cambia dentro del proceso). Límite de 25 s para preparar el motor; si se pasa, esa lectura usa Tesseract.
- `next.config.ts`: `@llamaindex/liteparse` es paquete externo y se incluye a mano en la ruta `/api/cv/parse` (el binario nativo y `libpdfium` se cargan por nombre y el análisis estático no los ve).
- Simulado en local con `/tmp` vacío: bajó los modelos y leyó las 16 franjas del CV 01 (en frío 17,5 s con mi conexión; 5 s con el motor ya cargado). En un runner de GitHub (Linux x64) la descarga tardó 2,2 s y 59 ms por lectura caliente.
- **Sin medir todavía:** el despliegue real en Vercel (tamaño final de la función, arranque en frío allí).
