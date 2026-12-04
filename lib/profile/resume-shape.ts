import { z } from "zod"
import { cvSchema, type CV } from "@/lib/schemas/cv"

/** El perfil de «Your resume»: el CV que la persona edita y cuándo lo guardó (sin dependencias de servidor: lo usan el navegador y la base). */
export type AccountResume = { cv: CV; updatedAt: string }

const schema = z.object({ cv: cvSchema, updatedAt: z.string().datetime() })

/** Lee con cuidado lo que viene de la base o del navegador; si no es válido, `null`. */
export function parseAccountResume(raw: unknown): AccountResume | null {
  const r = schema.safeParse(raw)
  return r.success ? r.data : null
}
