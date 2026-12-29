// Prueba la revisión con Ollama de los títulos de publicaciones guardadas: node --env-file=.env.local scripts/qa/refine-tracked.mjs
import "../ts-alias.mjs"
const { getDb } = await import("../../lib/db/index.ts")
const { refineTrackedTitles } = await import("../../lib/enrich/title-ai.ts")
console.log(await refineTrackedTitles(getDb(), 5))
process.exit(0)
