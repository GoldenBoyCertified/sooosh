import { GROUP_LABEL, isTip, type RuleGroup, type RuleDef, type Weight } from "./rules"

/**
 * Lo que le falta a un archivo para ser compatible con un ATS, SACADO DEL VERIFICADOR (reglas de `rules.ts`, sin IA): cada punto es una regla de formato que no se cumplió, con su arreglo.
 * Decisión de Juan (30-nov-2026): sin IA, porque así es rápido, gratis, verificable y no puede inventar nada.
 */
export type Finding = { id: string; group: RuleGroup; groupLabel: string; title: string; weight: Weight; level: string; fix: string }
export type Findings = { fail: Finding[]; ok: number; total: number }

/** Importancia, de la más a la menos grave (mismo orden que los pesos de `rules.ts`). */
export const LEVEL_LABEL: Record<Weight, string> = { C: "Crítico", A: "Importante", M: "Medio", B: "Menor" }
const ORDER: Weight[] = ["C", "A", "M", "B"]

/** Reglas de FORMATO (los consejos de contenido no cuentan: dependen de lo que escribió la persona) → los puntos que fallan, de más a menos importantes, y cuántos de los aplicables se cumplen. */
export function summarizeFindings(rules: (Pick<RuleDef, "id" | "group" | "title" | "weight" | "fix"> & { status: "pass" | "fail" | "na" })[]): Findings {
  const applicable = rules.filter((r) => r.status !== "na" && !isTip(r.id))
  const fail = applicable
    .filter((r) => r.status === "fail")
    .map((r): Finding => ({ id: r.id, group: r.group, groupLabel: GROUP_LABEL[r.group], title: r.title, weight: r.weight, level: LEVEL_LABEL[r.weight], fix: r.fix }))
    .sort((a, b) => ORDER.indexOf(a.weight) - ORDER.indexOf(b.weight))
  return { fail, ok: applicable.length - fail.length, total: applicable.length }
}

/**
 * Lo que cambió entre el archivo ORIGINAL y la versión ATS generada, punto por punto: lo que el original no cumplía y la versión nueva ya cumple (`fixed`) y lo que sigue sin cumplirse (`pending`).
 * Solo se comparan los puntos que fallaban en el original: sirve para el resumen «Lo que cambiamos» (Juan, 30-nov-2026).
 */
export function changesSummary(originalFail: Finding[], newFail: Finding[]): { fixed: Finding[]; pending: Finding[] } {
  const still = new Set(newFail.map((f) => f.id))
  return { fixed: originalFail.filter((f) => !still.has(f.id)), pending: originalFail.filter((f) => still.has(f.id)) }
}
