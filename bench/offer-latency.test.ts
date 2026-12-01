import { readFileSync } from "node:fs"
import { it } from "vitest"
import { parseOfferText } from "@/lib/ai/parse-offer"
import { cleanOfferText } from "@/lib/offer/clean"

/** Cuánto tarda cada etapa de leer una oferta con Ollama real (BENCH_OFFER_TEXT = archivo con el texto). */
it("tiempos por etapa", { timeout: 600_000 }, async () => {
  const text = readFileSync(process.env.BENCH_OFFER_TEXT!, "utf8")
  for (let i = 0; i < 3; i++) {
    const t0 = Date.now()
    const c = await cleanOfferText(text, { useLlm: false })
    const t1 = Date.now()
    const p = await parseOfferText(c.text)
    const t2 = Date.now()
    console.log(`corrida ${i + 1}: limpiar ${t1 - t0} ms (modelo: ${c.llm}, quitó ${c.removed}) · separar ${t2 - t1} ms (vía ${p.via}) · total ${t2 - t0} ms`)
  }
})
