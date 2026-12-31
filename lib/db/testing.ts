import { readFileSync } from "node:fs"
import path from "node:path"
import { PGlite } from "@electric-sql/pglite"
import { drizzle } from "drizzle-orm/pglite"
import type { Db } from "./index"

/**
 * Postgres de mentira para las pruebas (PGlite: Postgres real compilado a WASM, en memoria, sin red ni cuentas).
 * Aplica las MISMAS migraciones que Supabase para la memoria (0001), la medición con consentimiento (0008) y el catálogo de fuentes (0013). Solo para pruebas.
 */
export async function createTestDb(): Promise<Db> {
  const client = new PGlite()
  // Supabase ya trae estos roles; la migración los usa en `revoke`.
  await client.exec("create role anon; create role authenticated;")
  for (const f of ["0001_memory.sql", "0008_events.sql", "0013_sources.sql", "0014_source_daily_stats.sql", "0022_source_magneto.sql", "0023_source_gallito.sql", "0024_source_infoempleo.sql", "0025_source_luk.sql", "0026_source_buk.sql", "0027_sources_all_roles.sql", "0030_source_empresas.sql", "0043_source_hireline.sql", "0059_role_rules.sql", "0060_source_workday.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
  return drizzle(client) as unknown as Db
}
