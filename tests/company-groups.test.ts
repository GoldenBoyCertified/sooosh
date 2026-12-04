import { describe, expect, it } from "vitest"
import { desiredOrder, groupsOf, orderByStart, planMoves, withGroupIds } from "@/lib/cv/company-groups"
import { cvSchema } from "@/lib/schemas/cv"

const role = (company: string, startDate: string, extra: object = {}) => ({ company, role: "R", startDate, bullets: [], ...extra })

describe("empresas con sus cargos", () => {
  it("los puestos seguidos con la misma empresa comparten un id; los demás no", () => {
    const cv = withGroupIds(cvSchema.parse({ header: { fullName: "Ana" }, experience: [role("Itti", "2025"), role("itti ", "2024"), role("Gopass", "2022"), role("Itti", "2020")] }))
    const ids = cv.experience.map((e) => e.groupId)
    expect(ids[0]).toBe(ids[1])
    expect(ids[2]).not.toBe(ids[0])
    expect(ids[3]).not.toBe(ids[0]) // no seguidos: otra empresa aunque el nombre se repita
    expect(withGroupIds(cv)).toBe(cv) // ya tienen id: no se toca nada
  })
  it("dos empresas sin nombre seguidas no se juntan si ya tienen id distinto", () => {
    const g = groupsOf([{ groupId: "a" }, { groupId: "a" }, { groupId: "b" }])
    expect(g).toEqual([{ id: "a", indexes: [0, 1] }, { id: "b", indexes: [2] }])
  })
  it("ordena los cargos del más reciente al más antiguo; sin fecha entendible, al final", () => {
    const roles = [{ startDate: "03/2019" }, { startDate: "" }, { startDate: "2024-08" }, { startDate: "Mar 2021" }]
    expect(orderByStart(roles, [0, 1, 2, 3])).toEqual([2, 3, 0, 1])
  })
  it("planMoves lleva una lista al orden pedido y desiredOrder deja cada empresa seguida", () => {
    const ids = ["a1", "b1", "a2", "c1"]
    const groups = [{ id: "A", indexes: [0, 2] }, { id: "B", indexes: [1] }, { id: "C", indexes: [3] }]
    const want = desiredOrder(ids, groups, ["B", "A", "C"])
    expect(want).toEqual(["b1", "a1", "a2", "c1"])
    const cur = [...ids]
    for (const m of planMoves(ids, want)) cur.splice(m.to, 0, ...cur.splice(m.from, 1))
    expect(cur).toEqual(want)
    expect(planMoves(ids, ids)).toEqual([])
  })
})
