import { readFileSync } from "node:fs"
import path from "node:path"
import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { getAccountDesign, parseAccountDesign, saveAccountDesign } from "@/lib/ats/design-account"
import { DEFAULT_DESIGN } from "@/lib/ats/design"
import { DESIGN_KEY, PAPER_AUTO_KEY, applyRemoteDesign, readStoredDesign, setDesign, setDesignChangeListener, setPaperAuto, resetDesign } from "@/lib/ats/design-store"
import { DesignSync } from "@/components/settings/design-sync"
import { API_POLICY } from "@/lib/auth/api-policy"

const ana = "11111111-1111-4111-8111-111111111111"
const luis = "22222222-2222-4222-8222-222222222222"
type Client = { exec: (q: string) => Promise<unknown> }

describe("diseño de los CV guardado en la cuenta", () => {
  let db: Db
  beforeEach(async () => {
    db = await createTestDb()
    const client = (db as unknown as { $client: Client }).$client
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    for (const f of ["0016_accounts.sql", "0021_profile_city.sql", "0033_profile_cv_design.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    for (const [id, n] of [[ana, "Ana"], [luis, "Luis"]]) await client.exec(`insert into public.profiles (id, name, country, role_interests) values ('${id}', '${n}', 'CO', '{Diseñador}')`)
  })

  it("sin nada guardado devuelve null; al guardar y leer vuelve lo mismo, y cada persona ve solo el suyo", async () => {
    expect(await getAccountDesign(db, ana)).toBeNull()
    const mine = { design: { ...DEFAULT_DESIGN, font: "Georgia" as const, bodyPt: 10 as const, headerAlign: "center" as const }, paperAuto: true }
    expect(await saveAccountDesign(db, ana, mine)).toBe(true)
    expect(await getAccountDesign(db, ana)).toEqual(mine)
    expect(await getAccountDesign(db, luis)).toBeNull()
  })
  it("lo inválido (de la red o de la base) vuelve al valor de siempre, campo por campo", () => {
    expect(parseAccountDesign({ design: { font: "Comic Sans", bodyPt: 9.5, marginMm: 99 }, paperAuto: "sí" })).toEqual({ design: { ...DEFAULT_DESIGN, bodyPt: 9.5 }, paperAuto: false })
    expect(parseAccountDesign(null)).toEqual({ design: DEFAULT_DESIGN, paperAuto: false })
  })
  it("la tabla limita el tamaño del dato y la ruta es de sesión", async () => {
    const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client
    await expect(client.exec(`update public.profiles set cv_design = jsonb_build_object('x', repeat('a', 5000)) where id = '${ana}'`)).rejects.toThrow()
    expect(API_POLICY.find((r) => r.route === "/api/design")?.access).toBe("sesion")
    const route = readFileSync("app/api/design/route.ts", "utf8")
    expect(route).toContain("getCurrentUser()")
    expect(route).toContain("user.id") // siempre el de la persona con sesión
  })
})

describe("el navegador sincroniza el diseño con la cuenta", () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
    vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} })
  })
  afterEach(() => {
    setDesignChangeListener(null)
    vi.unstubAllGlobals()
  })

  it("cada cambio local avisa al que guarda en la cuenta; lo que llega de la cuenta se pone en el navegador SIN volver a guardarse", () => {
    const calls: string[] = []
    setDesignChangeListener(() => calls.push("guardar"))
    setDesign({ font: "Georgia" })
    setPaperAuto(true)
    resetDesign()
    expect(calls).toEqual(["guardar", "guardar", "guardar"])
    applyRemoteDesign({ ...DEFAULT_DESIGN, font: "Palatino" }, true)
    expect(calls).toHaveLength(3)
    expect(JSON.parse(store.get(DESIGN_KEY)!).font).toBe("Palatino")
    expect(store.get(PAPER_AUTO_KEY)).toBe("1")
  })
  it("lo que se guarda en la cuenta es lo guardado en el navegador, sin resolver «según tu país»", () => {
    setDesign({ marginMm: 15 })
    setPaperAuto(true)
    expect(readStoredDesign()).toEqual({ design: { ...DEFAULT_DESIGN, marginMm: 15 }, paperAuto: true })
  })
  it("está montado en toda la app y solo lee/guarda el diseño (nunca datos del CV)", () => {
    expect(readFileSync("app/layout.tsx", "utf8")).toContain("<DesignSync />")
    expect(renderToStaticMarkup(<DesignSync />)).toBe("")
    const src = readFileSync("components/settings/design-sync.tsx", "utf8")
    expect(src).toContain('"/api/design"')
    expect(src).not.toContain("search-profile") // no toca el CV de la persona
    expect(src).not.toContain("schemas/cv")
  })
})
