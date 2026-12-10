/**
 * Línea base del detector sobre formularios reales (Fase 0 de docs/PLAN-EXTENSION-FORMULARIOS.md).
 * Compara lo que decide `detect` con la verdad de referencia anotada a mano en `expected.json` de cada conjunto:
 *  - «entrenamiento» (`fixtures/forms`): con estos formularios se construyó el diccionario; su resultado NO dice cómo funciona con formularios nuevos.
 *  - «aparte» (`fixtures/holdout`): empresas que el diccionario no vio; se anotaron ANTES de ejecutar el detector. Este es el número que cuenta.
 * Métricas:
 *  - Cobertura (recall):  campos que el perfil puede llenar y se llenaron con el dato correcto ÷ campos que debían llenarse.
 *  - Precisión:           campos llenados con el dato correcto ÷ campos llenados.
 *  - Error crítico:       un campo llenado con un dato que NO le corresponde (incluye llenar uno sensible). Meta: 0.
 * Lo que no figura en la verdad de referencia es «otro» (no se llena).
 */
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { parseHTML } from "linkedom"
import { describe, expect, test } from "vitest"
import { detectAll, FILL_KINDS, NEVER_KINDS, SEGURO } from "../core/detect"
import { collectFields, type RawField } from "../core/fields"

type Annotation = [op: "=" | "^", text: string, kind: string, type?: string, keyHas?: string]
const SETS = [
  { id: "entrenamiento", dir: path.join(__dirname, "fixtures", "forms"), medir: true },
  { id: "aparte", dir: path.join(__dirname, "fixtures", "holdout"), medir: true },
  { id: "es-pt", dir: path.join(__dirname, "fixtures", "espt"), medir: true },
  { id: "latam", dir: path.join(__dirname, "fixtures", "latam"), medir: true },
  { id: "colombia", dir: path.join(__dirname, "fixtures", "colombia"), medir: true },
  { id: "startups-co", dir: path.join(__dirname, "fixtures", "startups"), medir: true },
  { id: "diseño", dir: path.join(__dirname, "fixtures", "diseno"), medir: true },
  { id: "diseño-2", dir: path.join(__dirname, "fixtures", "diseno2"), medir: true },
  { id: "local-es", dir: path.join(__dirname, "fixtures", "local"), medir: true },
  // VALIDACIÓN (Fase 1): se anotó y congeló ANTES de mejorar el detector. Su estructura se comprueba siempre; el detector se mide SOLO con VALIDACION=1 (una vez, al cerrar la fase).
  { id: "validación", dir: path.join(__dirname, "fixtures", "validation"), medir: process.env.VALIDACION === "1" },
]

const namesOf = (dir: string) => readdirSync(dir).filter((n) => n.endsWith(".html")).map((n) => n.replace(".html", "")).sort()
const expectedOf = (dir: string) => JSON.parse(readFileSync(path.join(dir, "expected.json"), "utf8")) as Record<string, Annotation[] | string>
const load = (dir: string, name: string): RawField[] => {
  const { document } = parseHTML(`<!doctype html><html><body>${readFileSync(path.join(dir, `${name}.html`), "utf8")}</body></html>`)
  return collectFields(document)
}
const matches = (f: RawField, a: Annotation) => {
  const l = f.label.toLowerCase()
  const t = a[1].toLowerCase()
  if (a[0] === "=" ? l !== t : !l.startsWith(t)) return false
  if (a[3] && (f.type || f.tag) !== a[3]) return false
  if (a[4] && !f.key.toLowerCase().includes(a[4])) return false
  return true
}

/** Verdad de referencia de una fixture: clave del campo → tipo de dato. */
function truthOf(expected: Record<string, Annotation[] | string>, name: string, fields: RawField[]) {
  const truth = new Map<string, string>()
  const problems: string[] = []
  for (const a of (expected[name] as Annotation[]) ?? []) {
    const hit = fields.filter((f) => matches(f, a))
    if (!hit.length) problems.push(`${name}: la anotación ${JSON.stringify(a)} no encontró ningún campo`)
    for (const f of hit) {
      if (truth.has(f.key)) problems.push(`${name}: el campo «${f.label}» (${f.key}) tiene dos anotaciones`)
      truth.set(f.key, a[2])
    }
  }
  return { truth, problems }
}

describe("verdad de referencia", () => {
  for (const set of SETS) {
    test(`${set.id}: hay una anotación para cada fixture y todas encuentran su campo`, () => {
      const expected = expectedOf(set.dir)
      const problems: string[] = []
      for (const n of namesOf(set.dir)) {
        expect(Array.isArray(expected[n]), `falta anotar ${n}`).toBe(true)
        problems.push(...truthOf(expected, n, load(set.dir, n)).problems)
      }
      expect(problems).toEqual([])
    })
  }
})

describe("línea base del detector", () => {
  for (const set of SETS.filter((s) => s.medir)) {
    test(`${set.id}: mide cobertura, precisión y errores críticos`, () => {
      const expected = expectedOf(set.dir)
      const names = namesOf(set.dir)
      let total = 0, shouldFill = 0, never = 0, filled = 0, correct = 0, neverDetected = 0
      let seguroFilled = 0, seguroCorrect = 0
      const critical: string[] = []
      const missed: string[] = []
      const neverMissed: string[] = []

      for (const n of names) {
        const fields = load(set.dir, n)
        const { truth } = truthOf(expected, n, fields)
        const detections = detectAll(fields)
        for (const [i, f] of fields.entries()) {
          total++
          const want = truth.get(f.key) ?? "other"
          const got = detections[i]
          const isFill = FILL_KINDS.has(want)
          const isNever = NEVER_KINDS.has(want)
          if (isFill) shouldFill++
          if (isNever) {
            never++
            if (NEVER_KINDS.has(got.kind)) neverDetected++
            else neverMissed.push(`${n} · «${f.label.slice(0, 50)}»: era ${want}, salió ${got.kind}`)
          }
          const didFill = FILL_KINDS.has(got.kind) && got.score >= 0.6
          const seguro = got.score >= SEGURO
          if (didFill) {
            filled++
            if (seguro) seguroFilled++
            if (got.kind === want) {
              correct++
              if (seguro) seguroCorrect++
            } else {
              critical.push(`${n} · «${f.label.slice(0, 50)}» (${f.key.slice(0, 30)}): se llenaría como ${got.kind}, debía ser ${want} [${got.via}]`)
            }
          } else if (isFill) {
            missed.push(`${n} · «${f.label.slice(0, 50)}»: debía ser ${want}, salió ${got.kind} [${got.via}]`)
          }
        }
      }
      const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)} %` : "—")
      console.log(
        [
          "",
          `=== CONJUNTO ${set.id.toUpperCase()} ===`,
          `campos lógicos: ${total} en ${names.length} formularios`,
          `deben llenarse con el perfil: ${shouldFill} · sensibles (nunca): ${never}`,
          `llenados: ${filled} · correctos: ${correct}`,
          `cobertura: ${pct(correct, shouldFill)} · precisión: ${pct(correct, filled)}`,
          `nivel «Seguro» (confianza ≥ 0,85): ${seguroFilled} llenados, ${seguroCorrect} correctos`,
          `sensibles reconocidos como sensibles: ${neverDetected} de ${never} (${pct(neverDetected, never)})`,
          `ERRORES CRÍTICOS: ${critical.length}`,
          ...critical.map((c) => `  ✗ ${c}`),
          `NO LLENADOS que debían (${missed.length}):`,
          ...missed.map((m) => `  · ${m}`),
          `SENSIBLES NO RECONOCIDOS (${neverMissed.length}; no se llenan igual, pero no se avisa «sensible»):`,
          ...neverMissed.map((m) => `  · ${m}`),
        ].join("\n"),
      )
      expect(total).toBeGreaterThan(0)
      // Metas de la Fase 1 (docs/PLAN-EXTENSION-FORMULARIOS.md). La validación tiene metas algo menores porque el detector no se ajustó mirándola.
      const validation = set.id === "validación"
      expect(critical, "errores críticos").toEqual([])
      expect(filled, "precisión: todo lo llenado es correcto").toBe(correct)
      expect(correct / shouldFill, "cobertura").toBeGreaterThanOrEqual(validation ? 0.9 : 0.95)
      if (never > 0) expect(neverDetected / never, "sensibles reconocidos").toBeGreaterThanOrEqual(validation ? 0.9 : 0.95)
    })
  }
})
