import { readFileSync } from "node:fs"
import path from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import type { Db } from "@/lib/db"
import { createTestDb } from "@/lib/db/testing"
import { MAX_SAVED_CVS, deactivateActiveCv, getActiveCv, getAtsVersion, listCvs, saveAtsVersion, saveValidatedCv, type StoredCv } from "@/lib/cv-store/store"
import { isCurrentVersion, type SavedAtsVersion } from "@/lib/ats/saved"
import { cvSchema } from "@/lib/schemas/cv"

const ana = "11111111-1111-4111-8111-111111111111"
const luis = "22222222-2222-4222-8222-222222222222"

const cv = (name: string) => cvSchema.parse({ header: { fullName: name }, summary: "Resumen", experience: [], education: [], skills: [], languages: [] })
const stored = (name: string, o: Partial<StoredCv> = {}): StoredCv => ({ cv: cv(name), label: name, validatedAt: "2026-11-26T10:00:00.000Z", ...o })

describe("CV validados de la cuenta", () => {
  let db: Db
  beforeEach(async () => {
    db = await createTestDb()
    const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client
    // Supabase Auth no existe en PGlite: un `auth.users` mínimo y `auth.uid()` para que corra la migración tal cual.
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    await client.exec(readFileSync(path.join(process.cwd(), "db/migrations/0017_cvs.sql"), "utf8"))
    await client.exec(readFileSync(path.join(process.cwd(), "db/migrations/0031_cv_ats_version.sql"), "utf8"))
  })

  it("guarda y devuelve TODO lo del formulario, incluidos los grupos de titulares con su nombre y el que está en uso", async () => {
    const full = cvSchema.parse({
      header: { fullName: "Ana", headline: "Diseñadora", taglines: ["Producto", "Estrategia"], taglineGroups: [["Diseño", "Figma"], ["Producto", "Estrategia"]], taglineGroupNames: ["Diseño", "Producto"], taglineActive: 1 },
      summary: "Resumen",
      certifications: [{ name: "Curso UX", issuer: "Coursera" }],
    })
    await saveValidatedCv(db, ana, { cv: full, label: "Ana", validatedAt: "2026-11-26T10:00:00.000Z" })
    expect((await getActiveCv(db, ana))?.cv).toEqual(full)
  })

  it("guarda y devuelve el CV activo con su archivo y fecha", async () => {
    await saveValidatedCv(db, ana, stored("Ana", { file: { name: "ana.pdf", type: "PDF", size: 1200, readMs: 3000 }, originalAts: { percent: 80, label: "casi", labelText: "Casi listo" }, fileId: "f1" }))
    const r = await getActiveCv(db, ana)
    expect(r?.cv.header.fullName).toBe("Ana")
    expect(r?.file).toEqual({ name: "ana.pdf", type: "PDF", size: 1200, readMs: 3000 })
    expect(r?.originalAts?.percent).toBe(80)
    expect(r?.fileId).toBe("f1")
    expect(r?.validatedAt).toBe("2026-11-26T10:00:00.000Z")
  })

  it("el mismo archivo corregido actualiza la fila; otro archivo manda el anterior al historial", async () => {
    await saveValidatedCv(db, ana, stored("Ana v1", { fileId: "f1" }))
    await saveValidatedCv(db, ana, stored("Ana v2", { fileId: "f1", validatedAt: "2026-11-27T10:00:00.000Z" }))
    expect(await listCvs(db, ana)).toHaveLength(1)
    expect((await getActiveCv(db, ana))?.cv.header.fullName).toBe("Ana v2")

    await saveValidatedCv(db, ana, stored("Ana otro", { fileId: "f2" }))
    const all = await listCvs(db, ana)
    expect(all).toHaveLength(2)
    expect(all.filter((x) => x.isActive)).toHaveLength(1)
    expect((await getActiveCv(db, ana))?.label).toBe("Ana otro")
  })

  it("cada persona ve solo lo suyo", async () => {
    await saveValidatedCv(db, ana, stored("Ana"))
    expect(await getActiveCv(db, luis)).toBeNull()
    await saveValidatedCv(db, luis, stored("Luis"))
    expect((await getActiveCv(db, ana))?.label).toBe("Ana")
    expect((await getActiveCv(db, luis))?.label).toBe("Luis")
  })

  it("al cambiar de CV no queda ninguno activo, pero el historial se conserva", async () => {
    await saveValidatedCv(db, ana, stored("Ana", { fileId: "f1" }))
    await deactivateActiveCv(db, ana)
    expect(await getActiveCv(db, ana)).toBeNull()
    expect(await listCvs(db, ana)).toHaveLength(1)
  })

  it("recorta el historial al máximo y conserva el activo", async () => {
    for (let i = 0; i < MAX_SAVED_CVS + 3; i++) await saveValidatedCv(db, ana, stored(`Ana ${i}`, { fileId: `f${i}` }))
    const all = await listCvs(db, ana)
    expect(all).toHaveLength(MAX_SAVED_CVS)
    expect((await getActiveCv(db, ana))?.label).toBe(`Ana ${MAX_SAVED_CVS + 2}`)
  })
})

describe("última versión ATS guardada en la cuenta (migración 0031)", () => {
  let db: Db
  beforeEach(async () => {
    db = await createTestDb()
    const client = (db as unknown as { $client: { exec: (q: string) => Promise<unknown> } }).$client
    await client.exec("create schema auth; create table auth.users (id uuid primary key); create function auth.uid() returns uuid language sql as 'select null::uuid';")
    await client.exec(`insert into auth.users (id) values ('${ana}'), ('${luis}')`)
    await client.exec(readFileSync(path.join(process.cwd(), "db/migrations/0017_cvs.sql"), "utf8"))
    await client.exec(readFileSync(path.join(process.cwd(), "db/migrations/0031_cv_ats_version.sql"), "utf8"))
  })
  const version = (cvValidatedAt: string, percent = 100): SavedAtsVersion =>
    ({ generatedAt: "2026-11-30T20:00:00.000Z", cvValidatedAt, doc: { name: "Ana" }, pdfName: "Ana.pdf", docxName: "Ana.docx", pages: 2, view: { percent } }) as unknown as SavedAtsVersion

  it("sin CV activo no hay dónde guardarla (devuelve false) y no se inventa una fila", async () => {
    expect(await saveAtsVersion(db, ana, version("2026-11-26T10:00:00.000Z"))).toBe(false)
    expect(await getAtsVersion(db, ana)).toBeNull()
  })
  it("se guarda en el CV activo y se lee de vuelta, con la validación de la que salió", async () => {
    await saveValidatedCv(db, ana, stored("Ana"))
    expect((await getAtsVersion(db, ana))!.version).toBeNull() // un CV recién validado aún no tiene versión
    expect(await saveAtsVersion(db, ana, version("2026-11-26T10:00:00.000Z", 94))).toBe(true)
    const r = (await getAtsVersion(db, ana))!
    expect(r.version).toMatchObject({ pdfName: "Ana.pdf", pages: 2, cvValidatedAt: "2026-11-26T10:00:00.000Z" })
    expect((r.version!.view as { percent: number }).percent).toBe(94)
    expect(r.cvValidatedAt).toBe("2026-11-26T10:00:00.000Z")
  })
  it("una versión nueva reemplaza a la anterior", async () => {
    await saveValidatedCv(db, ana, stored("Ana"))
    await saveAtsVersion(db, ana, version("2026-11-26T10:00:00.000Z", 80))
    await saveAtsVersion(db, ana, version("2026-11-26T10:00:00.000Z", 100))
    expect(((await getAtsVersion(db, ana))!.version!.view as { percent: number }).percent).toBe(100)
  })
  it("cada persona ve solo la suya, y guardarla no mueve el CV validado ni su fecha", async () => {
    await saveValidatedCv(db, ana, stored("Ana"))
    await saveValidatedCv(db, luis, stored("Luis"))
    await saveAtsVersion(db, ana, version("2026-11-26T10:00:00.000Z"))
    expect((await getAtsVersion(db, luis))!.version).toBeNull()
    expect((await getActiveCv(db, ana))!.validatedAt).toBe("2026-11-26T10:00:00.000Z")
  })
  it("si la persona corrige y vuelve a validar su CV (mismo archivo), la versión conserva su validación de origen y queda desactualizada", async () => {
    await saveValidatedCv(db, ana, stored("Ana", { fileId: "f1" }))
    await saveAtsVersion(db, ana, version("2026-11-26T10:00:00.000Z"))
    await saveValidatedCv(db, ana, stored("Ana", { fileId: "f1", validatedAt: "2026-11-30T12:00:00.000Z" }))
    const r = (await getAtsVersion(db, ana))!
    expect(isCurrentVersion(r.version, r.cvValidatedAt)).toBe(false)
    expect(isCurrentVersion(r.version, "2026-11-26T10:00:00.000Z")).toBe(true)
  })
  it("un CV nuevo (otro archivo) empieza sin versión, y la versión del anterior queda en su historial", async () => {
    await saveValidatedCv(db, ana, stored("Ana", { fileId: "f1" }))
    await saveAtsVersion(db, ana, version("2026-11-26T10:00:00.000Z"))
    await saveValidatedCv(db, ana, stored("Ana Dos", { fileId: "f2", validatedAt: "2026-11-30T12:00:00.000Z" }))
    expect((await getAtsVersion(db, ana))!.version).toBeNull()
  })
  it("el tamaño está acotado (≤ 200 000 bytes): una versión absurda no entra", async () => {
    await saveValidatedCv(db, ana, stored("Ana"))
    const grande = { ...version("2026-11-26T10:00:00.000Z"), doc: { texto: "x".repeat(400_000) } } as unknown as SavedAtsVersion
    await expect(saveAtsVersion(db, ana, grande)).rejects.toThrow()
  })
})
