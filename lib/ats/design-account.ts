import { eq } from "drizzle-orm"
import type { Db } from "@/lib/db"
import { profiles } from "@/lib/db/schema"
import { DEFAULT_DESIGN, parseDesign, type AtsDesign } from "./design"

/** El diseño de los CV guardado en la cuenta (`profiles.cv_design`, migración 0033): las opciones elegidas y si el tamaño de hoja es «según tu país». Nunca datos del CV. */
export type AccountDesign = { design: AtsDesign; paperAuto: boolean }

/** Lee con cuidado lo que viene de la base o del navegador: cada campo se valida y lo inválido vuelve al valor de siempre. */
export function parseAccountDesign(raw: unknown): AccountDesign {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>
  return { design: parseDesign(o.design ?? DEFAULT_DESIGN), paperAuto: o.paperAuto === true }
}

export async function getAccountDesign(db: Db, userId: string): Promise<AccountDesign | null> {
  const [row] = await db.select({ d: profiles.cvDesign }).from(profiles).where(eq(profiles.id, userId)).limit(1)
  return row?.d ? parseAccountDesign(row.d) : null
}

/** Guarda el diseño en el perfil de la persona (solo el suyo). Devuelve si había un perfil donde guardarlo. */
export async function saveAccountDesign(db: Db, userId: string, value: AccountDesign): Promise<boolean> {
  const rows = await db.update(profiles).set({ cvDesign: parseAccountDesign(value) }).where(eq(profiles.id, userId)).returning({ id: profiles.id })
  return rows.length > 0
}
