import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { API_POLICY } from "@/lib/auth/api-policy"
import { getAccountStories, saveAccountStories } from "@/lib/stories/account"
import { MAX_STORIES, missingParts, parseStories, parseStoriesRequest, bulletMetric, suggestFromCv, type Story } from "@/lib/stories/shape"
import { cvSchema } from "@/lib/schemas/cv"

const story = (over: Partial<Story> = {}): Story => ({ id: "hist-0001", title: "Rediseño del checkout", context: "Se abandonaba el pago.", action: "Rediseñé el flujo en tres pasos.", result: "Subió la conversión.", metric: "−30 % de abandono", skills: ["Figma"], link: "", source: "manual", updatedAt: "2026-12-11T00:00:00.000Z", ...over })

describe("banco de historias: forma y validación", () => {
  it("una historia necesita título y algo de contenido; el enlace solo http(s)", () => {
    expect(parseStories([story()])).toHaveLength(1)
    expect(parseStories([story({ title: "" })])).toHaveLength(0)
    expect(parseStories([story({ context: "", action: "", result: "" })])).toHaveLength(0)
    expect(parseStories([story({ link: "javascript:alert(1)" })])).toHaveLength(0)
    expect(parseStories([story({ link: "https://juan.example.com/caso" })])).toHaveLength(1)
  })
  it("lo inválido o repetido se descarta al leer, y nunca pasa de 12", () => {
    const many = Array.from({ length: 20 }, (_, i) => story({ id: `hist-${String(i).padStart(4, "0")}` }))
    expect(parseStories(many)).toHaveLength(MAX_STORIES)
    expect(parseStories([story(), story()])).toHaveLength(1)
    expect(parseStories("x")).toEqual([])
    expect(parseStories([{ basura: true }, story()])).toHaveLength(1)
  })
  it("la petición de guardado es estricta: todas válidas, sin ids repetidos y hasta 12", () => {
    expect(parseStoriesRequest({ stories: [story()] })).toHaveLength(1)
    expect(parseStoriesRequest({ stories: [story(), story({ title: "" })] })).toBeNull()
    expect(parseStoriesRequest({ stories: [story(), story()] })).toBeNull()
    expect(parseStoriesRequest({ stories: Array.from({ length: 13 }, (_, i) => story({ id: `hist-${String(i).padStart(4, "0")}` })) })).toBeNull()
    expect(parseStoriesRequest({ stories: [] })).toEqual([])
    expect(parseStoriesRequest(null)).toBeNull()
  })
  it("dice qué le falta a una historia", () => {
    expect(missingParts(story())).toEqual([])
    expect(missingParts(story({ result: "", metric: "" }))).toEqual(["el resultado", "una cifra"])
  })
  it("recorta lo que pasa del límite en vez de aceptarlo largo", () => {
    expect(parseStories([story({ title: "x".repeat(200) })])).toHaveLength(0) // el título pasa de 80: inválido
    expect(parseStories([story({ skills: Array.from({ length: 9 }, (_, i) => `h${i}`) })])).toHaveLength(0)
  })
})

describe("sugerencias a partir de «Your resume»: nada inventado", () => {
  const cv = cvSchema.parse({
    header: { fullName: "Ana" },
    experience: [
      { company: "Ueno", role: "Product Designer", startDate: "2024", bullets: ["Rediseñé el onboarding y bajó el abandono 30 %.", "Documenté el sistema de diseño.", "Lideré 4 diseñadores."] },
      { company: "Monchis", role: "Semi Senior", startDate: "2022", bullets: ["Redujo el tiempo de entrega de 5 a 2 días."] },
    ],
  })
  it("la acción es la viñeta TAL CUAL y la cifra es un trozo de esa viñeta; contexto y resultado quedan vacíos para la persona", () => {
    const [first] = suggestFromCv(cv, [])
    expect(cv.experience.flatMap((e) => e.bullets)).toContain(first.action)
    expect(first.action).toContain(first.metric)
    expect(first.context).toBe("")
    expect(first.result).toBe("")
    expect(first.source).toBe("cv")
    expect(first.title).toMatch(/·/)
  })
  it("salen todos los empleos en el orden del CV y, dentro de cada uno, las de mejor cifra primero", () => {
    const out = suggestFromCv(cv, [])
    expect(out.map((s) => s.metric)).toEqual(["30 %", "4 diseñadores", "", "de 5 a 2 días"])
    const many = cvSchema.parse({ header: { fullName: "Ana" }, experience: ["A", "B", "C"].map((company) => ({ company, role: "PD", startDate: "2020", bullets: [1, 2, 3, 4, 5].map((n) => `Entregué ${n}0 pantallas.`) })) })
    expect(suggestFromCv(many, [])).toHaveLength(15)
  })
  it("la cifra es la del resultado, no el primer número de la viñeta", () => {
    const cases: [string, string][] = [
      ["Diseñé 12 componentes (n = 8.400): la conversión subió de 4,2% a 6,1% y el tiempo bajó 22%.", "de 4,2% a 6,1%"],
      ["La síntesis de 15 entrevistas pasó de 2 semanas a 3 días.", "de 2 semanas a 3 días"],
      ["Con 95% de pantallas conformes, −30% de bugs; seguimiento a 90 días.", "−30%"],
      ["Reducción del 35% en consultas y +9 pts de CSAT.", "+9 pts de CSAT"],
      ["Audité la superapp (+300K usuarios) y redujo 25% los tickets.", "25%"],
      ["Diseñé para B2B en 2024 un sistema con 60 componentes.", "60 componentes"],
      ["Documenté el sistema de diseño.", ""],
    ]
    for (const [bullet, metric] of cases) expect(bulletMetric(bullet).metric).toBe(metric)
  })
  it("no repite lo que ya está en el banco", () => {
    const first = suggestFromCv(cv, [])[0]
    expect(suggestFromCv(cv, [first]).some((s) => s.id === first.id)).toBe(false)
    expect(suggestFromCv(cvSchema.parse({ header: { fullName: "Ana" } }), [])).toEqual([])
  })
  it("el id es estable: la misma viñeta siempre da el mismo", () => expect(suggestFromCv(cv, []).map((s) => s.id)).toEqual(suggestFromCv(cv, []).map((s) => s.id)))
})

describe("banco de historias en la cuenta", () => {
  const ana = "11111111-1111-4111-8111-111111111111"
  const luis = "22222222-2222-4222-8222-222222222222"
  let db: Db
  beforeEach(async () => {
    db = await createTestDb()
    const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    for (const f of ["0016_accounts.sql", "0021_profile_city.sql", "0034_profile_resume.sql", "0035_profile_resume_size.sql", "0036_profile_extension_prefs.sql", "0037_profile_salary_expectation.sql", "0039_profile_stories.sql"]) await client.exec(readFileSync(path.join(process.cwd(), "db/migrations", f), "utf8"))
    for (const [id, n] of [[ana, "Ana"], [luis, "Luis"]]) await client.exec(`insert into public.profiles (id, name, country, role_interests) values ('${id}', '${n}', 'CO', '{Diseñador}')`)
  })
  it("guarda y lee las de cada persona; no se mezclan; vaciar las borra", async () => {
    expect(await getAccountStories(db, ana)).toEqual([])
    expect(await saveAccountStories(db, ana, [story()])).toBe(true)
    expect(await getAccountStories(db, ana)).toEqual([story()])
    expect(await getAccountStories(db, luis)).toEqual([])
    await saveAccountStories(db, ana, [])
    expect(await getAccountStories(db, ana)).toEqual([])
  })
  it("el tope de tamaño de la base se respeta con 12 historias al máximo", async () => {
    const big = Array.from({ length: MAX_STORIES }, (_, i) => story({ id: `hist-${String(i).padStart(4, "0")}`, context: "c".repeat(400), action: "a".repeat(600), result: "r".repeat(400), skills: Array.from({ length: 8 }, () => "s".repeat(30)) }))
    expect(await saveAccountStories(db, ana, big)).toBe(true)
    expect(await getAccountStories(db, ana)).toHaveLength(MAX_STORIES)
  })
  it("la ruta es de sesión", () => expect(API_POLICY.find((p) => p.route === "/api/stories")?.access).toBe("sesion"))
})
