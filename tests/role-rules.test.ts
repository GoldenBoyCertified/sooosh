import { afterEach, beforeAll, describe, expect, it } from "vitest"
import { createTestDb } from "@/lib/db/testing"
import { classifyRole } from "@/lib/jobs/classify"
import { addRoleRule, cleanWords, deleteRoleRule, listRoleRules, loadRoleRules, ruleMatches, setRoleRuleActive, setRoleRules } from "@/lib/jobs/role-rules"
import type { Db } from "@/lib/db"

afterEach(() => setRoleRules([]))

describe("coincidencia de palabras", () => {
  it("limpia tildes, mayúsculas, símbolos y repetidas", () => {
    expect(cleanWords(["Product Design", "ENGINEER", "design", "a"])).toEqual(["product", "design", "engineer"])
  })
  it("«todas» exige cada palabra completa; «cualquiera» basta con una", () => {
    const all = { words: ["product", "design", "engineer"], matchAll: true }
    expect(ruleMatches(all, "senior product design engineer")).toBe(true)
    expect(ruleMatches(all, "software engineer")).toBe(false)
    expect(ruleMatches({ ...all, matchAll: false }, "software engineer")).toBe(true)
    // palabra completa: «ia» no está dentro de «diseno»
    expect(ruleMatches({ words: ["ia"], matchAll: true }, "diseno industrial")).toBe(false)
    expect(ruleMatches({ words: ["ia"], matchAll: true }, "ingeniero de ia")).toBe(true)
  })
})

describe("efecto en classifyRole", () => {
  it("incluir ubica un título que las reglas fijas no resuelven", () => {
    expect(classifyRole({ title: "Mago del Prompt Wrangler" }).tech).toBe(false)
    setRoleRules([{ id: "1", kind: "incluir", family: "datos", words: ["prompt", "wrangler"], matchAll: true, note: null, active: true }])
    expect(classifyRole({ title: "Mago del Prompt Wrangler" })).toMatchObject({ family: "datos", tech: true })
  })
  it("excluir manda sobre las reglas fijas", () => {
    expect(classifyRole({ title: "Desarrollador Java Senior" }).tech).toBe(true)
    setRoleRules([{ id: "2", kind: "excluir", family: null, words: ["java", "docente"], matchAll: false, note: null, active: true }])
    expect(classifyRole({ title: "Desarrollador Java Senior" }).tech).toBe(false)
  })
  it("una regla inactiva no hace nada", () => {
    setRoleRules([{ id: "3", kind: "excluir", family: null, words: ["java"], matchAll: true, note: null, active: false }])
    expect(classifyRole({ title: "Desarrollador Java" }).tech).toBe(true)
  })
})

describe("guardado", () => {
  let db: Db
  beforeAll(async () => {
    db = await createTestDb()
  })
  it("crea, desactiva, carga y borra", async () => {
    const r = await addRoleRule(db, { kind: "incluir", family: "diseno-digital", words: ["Product Design", "Engineer"], matchAll: true })
    expect(r.words).toEqual(["product", "design", "engineer"])
    expect(await loadRoleRules(db)).toBe(1)
    await setRoleRuleActive(db, r.id, false)
    expect(await loadRoleRules(db)).toBe(0)
    await deleteRoleRule(db, r.id)
    expect(await listRoleRules(db)).toHaveLength(0)
  })
  it("la excluyente no guarda familia", async () => {
    const r = await addRoleRule(db, { kind: "excluir", family: "datos", words: ["pasante"], matchAll: true })
    expect(r.family).toBeNull()
  })
})
