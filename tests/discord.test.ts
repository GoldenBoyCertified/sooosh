import { generateKeyPairSync, sign } from "node:crypto"
import { describe, expect, it } from "vitest"
import { COMMAND_NAME, handleInteraction, linksOf, MODAL_ID, type DiscordDeps, type Interaction } from "@/lib/discord/interactions"
import { verifyDiscord } from "@/lib/discord/verify"

const { publicKey, privateKey } = generateKeyPairSync("ed25519")
const pubHex = (publicKey.export({ format: "der", type: "spki" }) as Buffer).subarray(-32).toString("hex")
const now = 1_800_000_000
const signed = (body: string, ts = String(now)) => ({ ts, sig: sign(null, Buffer.from(ts + body), privateKey).toString("hex") })

describe("firma de Discord", () => {
  const body = '{"type":1}'
  it("acepta una firma válida y rechaza cuerpo, hora o clave alterados", () => {
    const { ts, sig } = signed(body)
    expect(verifyDiscord(pubHex, sig, ts, body, now)).toBe(true)
    expect(verifyDiscord(pubHex, sig, ts, '{"type":2}', now)).toBe(false)
    expect(verifyDiscord(pubHex, sig, String(now + 1), body, now)).toBe(false)
    expect(verifyDiscord("00".repeat(32), sig, ts, body, now)).toBe(false)
  })
  it("rechaza firmas viejas (repetición) y entradas basura sin lanzar errores", () => {
    const old = signed(body, String(now - 3600))
    expect(verifyDiscord(pubHex, old.sig, old.ts, body, now)).toBe(false)
    expect(verifyDiscord(undefined, null, null, body, now)).toBe(false)
    expect(verifyDiscord(pubHex, "zz", String(now), body, now)).toBe(false)
    expect(verifyDiscord("no-es-hex", "a".repeat(128), String(now), body, now)).toBe(false)
  })
})

const key = "sk_" + "A".repeat(43)
const saved: string[] = []
const followUps: string[] = []
const jobs: (() => Promise<void>)[] = []
const mk = (linked: boolean): DiscordDeps => ({
  userOfDiscord: async () => (linked ? "u1" : null),
  link: async (_id, k) => k === key,
  save: async (_u, url) => (saved.push(url), url.includes("malo") ? { ok: false, mensaje: "No se pudo guardar." } : { ok: true, titulo: "Diseñador", mensaje: "Guardada en Sooosh." }),
  followUp: async (_a, _t, c) => void followUps.push(c),
  later: (j) => void jobs.push(j),
})
const cmd = (content: string, extra: Partial<Interaction> = {}): Interaction => ({ type: 2, application_id: "app", token: "tok", user: { id: "d1" }, data: { name: COMMAND_NAME, type: 3, target_id: "m1", resolved: { messages: { m1: { content } } } }, ...extra })

describe("«Guardar en Sooosh» en Discord", () => {
  it("responde al PING de Discord", async () => {
    expect(await handleInteraction({ type: 1 }, mk(false))).toEqual({ type: 1 })
  })
  it("sin vínculo pide la clave en una ventana privada (nunca como opción visible del chat)", async () => {
    const r = (await handleInteraction(cmd("hola https://x.com/job"), mk(false))) as { type: number; data: { custom_id: string; components: { components: { min_length: number }[] }[] } }
    expect(r.type).toBe(9)
    expect(r.data.custom_id).toBe(MODAL_ID)
    expect(r.data.components[0].components[0].min_length).toBe(46)
  })
  it("vincula con una clave válida y rechaza una falsa", async () => {
    const modal = (value: string): Interaction => ({ type: 5, user: { id: "d1" }, data: { custom_id: MODAL_ID, components: [{ components: [{ value }] }] } })
    expect(JSON.stringify(await handleInteraction(modal(key), mk(false)))).toContain("Vinculado")
    expect(JSON.stringify(await handleInteraction(modal("sk_corta"), mk(false)))).toContain("no vale")
    expect(JSON.stringify(await handleInteraction(modal("sk_" + "B".repeat(43)), mk(false)))).toContain("no vale")
  })
  it("vinculado: responde en diferido, guarda solo los enlaces y avisa por mensaje privado", async () => {
    saved.length = 0; followUps.length = 0; jobs.length = 0
    const r = (await handleInteraction(cmd("Buscamos diseñador https://empresa.com/jobs/1 y https://malo.com/x"), mk(true))) as { type: number; data: { flags: number } }
    expect(r).toEqual({ type: 5, data: { flags: 64 } })
    await jobs[0]()
    expect(saved).toEqual(["https://empresa.com/jobs/1", "https://malo.com/x"])
    expect(followUps[0]).toContain("✅ Diseñador")
    expect(followUps[0]).toContain("⚠️")
    expect(followUps[0]).not.toContain("Buscamos")
  })
  it("sin enlaces no guarda nada, y las órdenes ajenas no hacen nada", async () => {
    saved.length = 0
    expect(JSON.stringify(await handleInteraction(cmd("solo texto sin enlace"), mk(true)))).toContain("No encontré un enlace")
    expect(JSON.stringify(await handleInteraction({ ...cmd("x"), data: { name: "otra", type: 3 } }, mk(true)))).toContain("No entiendo")
    expect(saved).toEqual([])
  })
})

describe("enlaces de un mensaje", () => {
  it("ignora Discord, GIFs, repetidos y pone tope de tres", () => {
    const m = { content: "https://discord.com/channels/1/2/3 https://tenor.com/g https://a.com/1, https://a.com/1 https://b.com/2) https://c.com/3 https://d.com/4", embeds: [{ url: "https://e.com/5" }] }
    expect(linksOf(m)).toEqual(["https://a.com/1", "https://b.com/2", "https://c.com/3"])
  })
  it("también toma el enlace de la vista previa", () => {
    expect(linksOf({ content: "mira", embeds: [{ url: "https://x.com/job" }] })).toEqual(["https://x.com/job"])
  })
})
