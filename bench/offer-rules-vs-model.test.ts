import { readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { it } from "vitest"
import { parseOfferText } from "@/lib/ai/parse-offer"
import { applyChannels, detectApply } from "@/lib/jobs/apply"
import { fold } from "@/lib/keywords/normalize"
import { cleanOfferText } from "@/lib/offer/clean"
import { refineIdentity } from "@/lib/offer/identity"
import type { Offer } from "@/lib/schemas/offer"

/**
 * Conjunto de prueba del analizador de ofertas (A4): publicaciones con la respuesta esperada (bench/gold/offers.json), contra el Ollama REAL.
 * Por cada caso se corre el pipeline completo (limpieza + estructura) UNA vez por repetición y se mide DOS veces sobre esa misma salida del modelo:
 * sin conciliar y conciliando las listas con los bloques del texto. Así la diferencia es solo la conciliación, no el azar del modelo.
 * Métricas: cargo, empresa, recall de cada lista, intrusos (líneas que NO deben estar en ninguna lista) y vías de postulación.
 * Escribe docs/bench-offers.json. Ejecutar: pnpm exec vitest run --config vitest.bench.config.mts bench/offers-gold.test.ts
 */
type Expect = { title: string | null; titleSource: string; company: string | null; requirements: string[]; responsibilities: string[]; niceToHave: string[]; mustNot: string[]; email?: string; form?: boolean }
type Case = { id: string; nota: string; text?: string; file?: string; expect: Expect }
const cases = JSON.parse(readFileSync(path.join(__dirname, "gold/offers.json"), "utf8")) as Case[]


const norm = (s: string) => fold(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim()
const has = (list: string[], want: string) => list.some((x) => norm(x).includes(norm(want)))

function score(c: Case, offer: Offer, text: string) {
  const e = c.expect
  const id = refineIdentity(offer, text)
  const titleOk = e.title ? norm(id.title) === norm(e.title) && id.titleSource === e.titleSource : id.titleSource !== "texto"
  const companyOk = e.company ? !!id.company && norm(id.company).includes(norm(e.company)) : !id.company
  const rec = (list: string[], want: string[]) => want.filter((w) => has(list, w)).length
  const wantTotal = e.requirements.length + e.responsibilities.length + e.niceToHave.length
  const got = rec(offer.requirements, e.requirements) + rec(offer.responsibilities, e.responsibilities) + rec(offer.niceToHave, e.niceToHave)
  const all = [...offer.requirements, ...offer.responsibilities, ...offer.niceToHave]
  const leaks = e.mustNot.filter((m) => has(all, m))
  const intruders = leaks.length
  const channels = applyChannels(detectApply({ sourceUrl: "texto:x", text }))
  const emailOk = e.email ? channels.some((ch) => ch.email === e.email) : true
  const formOk = e.form ? channels.some((ch) => ch.method === "formulario") : true
  return { titleOk, companyOk, wantTotal, got, intruders, leaks, mustNot: e.mustNot.length, applyOk: emailOk && formOk }
}


/** Reglas de títulos de sección contra el modelo, sobre los mismos casos de referencia: ¿cuándo se activan y pierden algo? */
it("reglas vs modelo", { timeout: 1_800_000 }, async () => {
  for (const c of cases) {
    const text = c.text ?? readFileSync(path.join(__dirname, "../tests/fixtures", c.file!), "utf8")
    const cleaned = await cleanOfferText(text, { useLlm: false })
    const r = await parseOfferText(cleaned.text, undefined, { rules: true })
    const used = r.meta.provider === "reglas"
    const m = await parseOfferText(cleaned.text, undefined, { rules: false })
    const a = score(c, r.data, text)
    const b = score(c, m.data, text)
    console.log(`${c.id}: reglas ${used ? "SÍ" : "no"} · reglas recall ${a.got}/${a.wantTotal} intrusos ${a.intruders} · modelo recall ${b.got}/${b.wantTotal} intrusos ${b.intruders}`)
  }
})
