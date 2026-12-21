import { beforeAll, describe, expect, it } from "vitest"
import { MAX_ACCOUNTS, accountViews, openAccounts, removeAccount, sameOrigin, sealAccounts, upsertAccount, type LinkedAccount } from "@/lib/auth/accounts"

const acc = (n: number): LinkedAccount => ({ id: `u${n}`, name: `Persona ${n}`, email: `p${n}@ejemplo.com`, device: `d${n}.u${n}.1.1.firma`, refresh: `refresh-secreto-${n}-unico` })

beforeAll(() => {
  process.env.AUTH_DEVICE_SECRET = "x".repeat(40)
})

describe("cuentas vinculadas (cookie cifrada)", () => {
  it("ida y vuelta, y el valor no deja ver ni el correo ni el token", async () => {
    const sealed = await sealAccounts([acc(1), acc(2)])
    expect(sealed).not.toContain("ejemplo")
    expect(sealed).not.toContain("refresh-secreto-1-unico")
    expect((await openAccounts(sealed)).map((a) => a.id)).toEqual(["u1", "u2"])
  })
  it("una cookie manipulada, vacía o con otra clave no abre nada", async () => {
    const sealed = await sealAccounts([acc(1)])
    const [iv, cipher] = sealed.split(".")
    expect(await openAccounts(`${iv}.${cipher.slice(0, -4)}AAAA`)).toEqual([])
    expect(await openAccounts("basura")).toEqual([])
    expect(await openAccounts(undefined)).toEqual([])
    process.env.AUTH_DEVICE_SECRET = "y".repeat(40)
    expect(await openAccounts(sealed)).toEqual([])
    process.env.AUTH_DEVICE_SECRET = "x".repeat(40)
  })
  it("el máximo es 4, sin repetidos, y nunca se descarta la cuenta activa", () => {
    let list: LinkedAccount[] = []
    for (let i = 1; i <= 6; i++) list = upsertAccount(list, acc(i), "u1")
    expect(list).toHaveLength(MAX_ACCOUNTS)
    expect(list.some((a) => a.id === "u1")).toBe(true) // la activa se protege aunque sea la más antigua
    list = upsertAccount([acc(1), acc(2), acc(3), acc(4)], acc(5), "u1")
    expect(list.map((a) => a.id)).toContain("u1")
    expect(upsertAccount([acc(1)], { ...acc(1), refresh: "nuevo" })).toEqual([{ ...acc(1), refresh: "nuevo" }])
  })
  it("quitar y mostrar sin secretos", () => {
    expect(removeAccount([acc(1), acc(2)], "u1").map((a) => a.id)).toEqual(["u2"])
    const view = accountViews([acc(1), acc(2)], "u2")
    expect(view[1].active).toBe(true)
    expect(JSON.stringify(view)).not.toContain("refresh")
  })
  it("solo acepta POST del mismo sitio", () => {
    const mk = (origin?: string) => new Request("https://sooosh.vercel.app/auth/cambiar", { method: "POST", headers: origin ? { origin } : {} })
    expect(sameOrigin(mk("https://sooosh.vercel.app"))).toBe(true)
    expect(sameOrigin(mk("https://malo.example"))).toBe(false)
    expect(sameOrigin(mk())).toBe(false)
  })
})
