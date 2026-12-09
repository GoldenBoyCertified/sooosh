import { eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { profiles } from "@/lib/db/schema"
import { parseAccountSalary, toStoredSalary, type AccountSalary } from "@/lib/extension/salary"

export async function getAccountSalary(db: Db, userId: string): Promise<AccountSalary> {
  const [row] = await db.select({ s: profiles.salaryExpectation }).from(profiles).where(eq(profiles.id, userId)).limit(1)
  return parseAccountSalary(row?.s)
}

/** Guarda la expectativa en la cuenta (solo la de la persona). Devuelve si había un perfil donde guardarla. */
export async function saveAccountSalary(db: Db, userId: string, value: AccountSalary): Promise<boolean> {
  const rows = await db.update(profiles).set({ salaryExpectation: toStoredSalary(value) }).where(eq(profiles.id, userId)).returning({ id: profiles.id })
  return rows.length > 0
}
