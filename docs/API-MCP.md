# Sooosh como herramienta de tu asistente de IA (MCP)

Aprobado por Juan el 21-dic-2026. Ruta: `POST /api/mcp` (JSON-RPC por HTTP, transporte «sin estado» de MCP; sin dependencias nuevas). Código: `lib/mcp/server.ts` (protocolo y herramientas), `lib/mcp/backend.ts` (conexión con la app), `lib/api-key.ts` (clave), `components/settings/assistant-settings.tsx` (Ajustes).

## Acceso
- Clave personal `sa_…` (43 caracteres), creada en Ajustes → «Conecta tu asistente de IA». Se ve una sola vez; se guarda el hash (`api_keys`, migración 0053); una por persona; se puede anular.
- Cabecera `Authorization: Bearer sa_…`. Sin clave o con clave falsa: 401. Distinta de la clave del Atajo (`sk_…`) a propósito: cada una abre solo lo suyo.
- Límites: por IP ANTES de consultar la base (probar claves al azar también tiene tope) y por clave después.

## Herramientas
- `buscar_ofertas` (texto, país, modalidad, nivel, solo con salario, límite ≤ 20): catálogo común, solo tecnología; búsqueda léxica (no usa la IA local).
- `ver_oferta` (id): descripción, cómo postular y señales de oferta fantasma.
- `mis_guardadas`, `mi_semana`: SOLO lo de la persona dueña de la clave (el `userId` sale de la clave, nunca de lo que mande el asistente).
- `guardar_enlace` (url): igual que el Atajo; solo agrega.

## Lo que NO puede
Borrar, editar, leer el CV ni datos personales (perfil, historias, salario). Una prueba falla si aparece una herramienta con nombre de borrar o editar.

## Riesgo conocido
Las ofertas son texto de terceros: pueden traer instrucciones escondidas (inyección de prompts). El servidor lo avisa en `instructions` y en la descripción de las herramientas; lo peor que un asistente engañado puede hacer con esta clave es guardar enlaces. Por eso no hay herramientas que borren o editen.

## Probar
`claude mcp add --transport http sooosh https://sooosh.vercel.app/api/mcp --header "Authorization: Bearer TU_CLAVE"` y pregunta: «busca ofertas de diseño de producto en Colombia».
