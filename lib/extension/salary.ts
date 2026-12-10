import { sanitizeSalary, type SalaryExpectation } from "@/extension/core/salary"

/**
 * La expectativa salarial de la cuenta (Fase 4b): lo que la persona escribe en Ajustes y si permite que el widget de la extensión la llene.
 * Solo viaja a la extensión con `enabled: true` y una expectativa válida. Sin dependencias de servidor.
 */
export type AccountSalary = { enabled: boolean; salary: SalaryExpectation | null }
export const EMPTY_ACCOUNT_SALARY: AccountSalary = { enabled: false, salary: null }

/**
 * Lee con cuidado lo que viene de la base o de la ruta. Acepta las DOS formas: la guardada en la base (`{ enabled, amount, currency… }`) y la que entrega
 * `GET /api/extension/salary` (`{ enabled, salary: { amount, currency… } }`). Antes solo entendía la primera y «Conectar» nunca llevaba el salario a la extensión.
 */
export function parseAccountSalary(raw: unknown): AccountSalary {
  if (!raw || typeof raw !== "object") return EMPTY_ACCOUNT_SALARY
  const r = raw as Record<string, unknown>
  const salary = sanitizeSalary(r.salary && typeof r.salary === "object" ? r.salary : r)
  return { enabled: r.enabled === true && salary !== null, salary }
}

/** Valida una petición de guardado: `{ enabled, salary }`. Encendido exige una expectativa válida; apagado conserva la que haya (o ninguna). */
export function parseAccountSalaryRequest(raw: unknown): AccountSalary | null {
  if (!raw || typeof raw !== "object") return null
  const r = raw as Record<string, unknown>
  if (typeof r.enabled !== "boolean") return null
  const salary = r.salary === null || r.salary === undefined ? null : sanitizeSalary(r.salary)
  if (r.salary !== null && r.salary !== undefined && salary === null) return null
  if (r.enabled && !salary) return null
  return { enabled: r.enabled, salary }
}

/** Lo que se guarda en la base: la expectativa y la bandera juntas. */
export const toStoredSalary = (a: AccountSalary) => (a.salary ? { enabled: a.enabled, ...a.salary } : null)

/** Lo que se entrega a la extensión: SOLO si está activada y es válida. */
export const salaryForExtension = (a: AccountSalary): SalaryExpectation | null => (a.enabled ? a.salary : null)
