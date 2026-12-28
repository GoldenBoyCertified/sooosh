import { readFileSync } from "node:fs"
import path from "node:path"
import { getTableName, is, Table } from "drizzle-orm"
import { beforeEach, describe, expect, it } from "vitest"
import * as schema from "@/lib/db/schema"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { buildExport } from "@/lib/account/export"
import { cvSchema } from "@/lib/schemas/cv"
import { saveValidatedCv } from "@/lib/cv-store/store"
import { saveTrackedOffer } from "@/lib/tracking/store"
import { offerSchema } from "@/lib/schemas/offer"

const ana = "11111111-1111-4111-8111-111111111111"
const luis = "22222222-2222-4222-8222-222222222222"
type Client = { exec: (q: string) => Promise<unknown>; query: <T>(q: string) => Promise<{ rows: T[] }> }

/** Las tablas que guardan datos de la persona y ya están en el archivo de exportación. Si se agrega una tabla nueva con datos de personas, esta prueba falla hasta que se exporte. */
const EXPORTED_TABLES = ["alerts", "api_keys", "collections", "cvs", "discord_links", "followed_candidates", "followed_companies", "notifications", "profiles", "push_subscriptions", "share_keys", "tracked_offers", "trusted_devices"]

describe("exportar y borrar la cuenta", () => {
  let db: Db
  let client: Client
  beforeEach(async () => {
    db = await createTestDb()
    client = (db as unknown as { $client: Client }).$client
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    // Basta un doble del directorio de empresas: la migración real depende de la tabla de ofertas.
    await client.exec("create table public.source_companies (id uuid primary key default gen_random_uuid(), name text not null); create table public.company_candidates (id uuid primary key default gen_random_uuid(), name text not null)")
    for (const f of ["0016_accounts.sql", "0017_cvs.sql", "0018_tracked_offers.sql", "0019_collections_notes.sql", "0020_alerts_notifications.sql", "0021_profile_city.sql", "0031_cv_ats_version.sql", "0033_profile_cv_design.sql", "0034_profile_resume.sql", "0035_profile_resume_size.sql", "0036_profile_extension_prefs.sql", "0037_profile_salary_expectation.sql", "0039_profile_stories.sql", "0045_followed_companies.sql", "0048_share_keys.sql", "0049_push_subscriptions.sql", "0053_api_keys.sql", "0054_discord_links.sql", "0056_followed_candidates.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    const cv = (n: string) => cvSchema.parse({ header: { fullName: n }, summary: "", experience: [], education: [], skills: [], languages: [] })
    const offer = (t: string) => offerSchema.parse({ title: t, company: "Acme", language: "es", requirements: ["SQL"], niceToHave: [], responsibilities: [] })
    await client.exec(`insert into public.source_companies (name) values ('Acme')`)
    await client.exec(`insert into public.company_candidates (name) values ('Banco Ejemplo')`)
    for (const [id, n] of [[ana, "Ana"], [luis, "Luis"]] as const) {
      await client.exec(`insert into public.profiles (id, name, country, role_interests) values ('${id}', '${n}', 'CO', '{Diseñador}')`)
      await client.exec(`insert into public.trusted_devices (user_id, label, expires_at) values ('${id}', 'Safari en macOS', now() + interval '1 day')`)
      await saveValidatedCv(db, id, { cv: cv(n), label: n, validatedAt: "2026-11-26T10:00:00.000Z" })
      await client.exec(`insert into public.collections (user_id, name) values ('${id}', 'Plan B')`)
      await client.exec(`insert into public.alerts (user_id, name, filters) values ('${id}', 'Datos en CO', '{"regions":["CO"]}')`)
      await client.exec(`insert into public.notifications (user_id, kind, title, href) values ('${id}', 'alerta', 'Algo nuevo', '/notificaciones')`)
      await client.exec(`insert into public.followed_companies (user_id, company_id) select '${id}', id from public.source_companies limit 1`)
      await client.exec(`insert into public.followed_candidates (user_id, candidate_id) select '${id}', id from public.company_candidates limit 1`)
      await client.exec(`insert into public.share_keys (user_id, key_hash) values ('${id}', 'huella-${n}')`)
      await client.exec(`insert into public.discord_links (discord_user_id, user_id, key_hash) values ('d-${n}', '${id}', 'huella-${n}')`)
      await client.exec(`insert into public.api_keys (user_id, key_hash) values ('${id}', 'huella-api-${n}')`)
      await client.exec(`insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values ('https://web.push.apple.com/${n}', '${id}', 'p', 'a')`)
      await saveTrackedOffer(db, id, { url: "https://empresa.com/e/1", offer: offer(`Oferta de ${n}`), text: `texto de ${n}` })
    }
  })

  it("el archivo trae TODO lo de la persona (perfil, CV, ofertas completas, dispositivos) y nada de otra", async () => {
    const d = await buildExport(db, ana, { email: "ana@x.com" }, new Date("2026-11-26T12:00:00Z"))
    expect(d.sooosh.exportedAt).toBe("2026-11-26T12:00:00.000Z")
    expect(d.cuenta.correo).toBe("ana@x.com")
    expect(d.perfil).toMatchObject({ nombre: "Ana", pais: "CO", cargosDeInteres: ["Diseñador"] })
    expect(d.cvs).toHaveLength(1)
    expect((d.cvs[0].cv as { header: { fullName: string } }).header.fullName).toBe("Ana")
    expect(d.cvs[0]).toHaveProperty("versionAts") // la última versión ATS guardada también se exporta (null si no hay)
    expect(d.ofertasGuardadas).toHaveLength(1)
    expect(d.ofertasGuardadas[0]).toMatchObject({ titulo: "Oferta de Ana", texto: "texto de Ana", categoria: null, nota: null, origen: "enlace" })
    expect(d.categorias).toHaveLength(1)
    expect(d.alertas).toMatchObject([{ nombre: "Datos en CO", condiciones: { regions: ["CO"] }, frecuencia: "cada_pasada", activa: true }])
    expect(d.notificaciones).toMatchObject([{ titulo: "Algo nuevo", leida: false }])
    expect(d.dispositivos).toHaveLength(1)
    expect(d.dispositivosConNotificaciones).toMatchObject([{ servicio: "web.push.apple.com" }])
    expect(d.claveDelAtajo).not.toBeNull()
    expect(d.claveDelAsistente).not.toBeNull()
    expect(d.discord).not.toBeNull()
    expect(JSON.stringify(d)).not.toContain("d-Ana")
    expect(d.empresasSeguidas).toMatchObject([{ nombre: "Acme" }])
    expect(JSON.stringify(d)).not.toContain("huella-")
    expect(JSON.stringify(d)).not.toContain("Luis")
  })

  it("toda tabla con `userId` en el esquema está en la lista de exportadas", () => {
    const withUser = Object.values(schema as Record<string, unknown>)
      .filter((t): t is Table => is(t, Table) && "userId" in t)
      .map((t) => getTableName(t))
    for (const name of withUser) expect(EXPORTED_TABLES, name).toContain(name)
  })

  it("borrar a la persona (auth.users) se lleva todos sus datos y deja los de otra", async () => {
    await client.exec(`delete from auth.users where id = '${ana}'`)
    for (const t of EXPORTED_TABLES) {
      const col = t === "profiles" ? "id" : "user_id"
      expect((await client.query<{ n: number }>(`select count(*)::int as n from public.${t} where ${col} = '${ana}'`)).rows[0].n, t).toBe(0)
      expect((await client.query<{ n: number }>(`select count(*)::int as n from public.${t} where ${col} = '${luis}'`)).rows[0].n, t).toBe(1)
    }
  })

  it("toda tabla que cuelga de la persona está en la exportación (si agregas una, expórtala)", async () => {
    const r = await client.query<{ t: string }>(`select distinct conrelid::regclass::text as t from pg_constraint where confrelid = 'auth.users'::regclass and contype = 'f'`)
    expect(r.rows.map((x) => x.t.replace("public.", "")).sort()).toEqual(EXPORTED_TABLES)
  })
})
