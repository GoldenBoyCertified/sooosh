import { createECDH, randomBytes } from "node:crypto"
import { describe, expect, it } from "vitest"
import { generateRequestDetails } from "web-push"
import { KEY_FORMAT, hashKey, newKey } from "@/lib/share-key"
import { shareReply } from "@/lib/share-reply"
import { isPushEndpoint, vapidKeys } from "@/lib/push"
import { trimPageText } from "@/lib/offer/post"

describe("Atajo sin pantalla", () => {
  it("la clave tiene forma fija y solo se guarda su hash", () => {
    const key = newKey()
    expect(key).toMatch(KEY_FORMAT)
    expect(hashKey(key)).not.toContain(key)
    expect(newKey()).not.toBe(key)
  })
  it("responde el texto de la notificación, o la dirección de la lista", () => {
    const say = (body: Parameters<typeof shareReply>[0]["body"]) => shareReply({ status: 200, body }, "https://lnkd.in/x", "https://s.app")
    expect(say({ kind: "offer", created: true, title: "Product Designer", company: "Acme" })).toBe("Guardada ✅ Product Designer · Acme")
    expect(say({ kind: "offer", created: false, title: "Product Designer", company: null })).toBe("Ya la tenías ↩︎ Product Designer")
    expect(say({ kind: "post", items: [] })).toBe("https://s.app/guardar?lista=1&texto=https%3A%2F%2Flnkd.in%2Fx")
    expect(say({ error: "El sitio respondió con error 429." })).toBe("No se guardó ⚠️ El sitio respondió con error 429.")
  })
})

describe("texto leído desde Safari", () => {
  it("deja solo la publicación", () => {
    const page = "Ana Pérez\nTalent Acquisition\n3 h • \n¡Estamos buscando Consultor UX/UI!\nMínimo 4 años.\nRecomendar\nComentar\nYo comenté algo privado"
    expect(trimPageText(page)).toBe("¡Estamos buscando Consultor UX/UI!\nMínimo 4 años.")
  })
})

describe("notificación propia", () => {
  it("las claves salen del secreto, siempre iguales, y solo se escribe a servicios conocidos", () => {
    const secret = "x".repeat(32)
    expect(vapidKeys(secret)).toEqual(vapidKeys(secret))
    expect(Buffer.from(vapidKeys(secret).publicKey, "base64url")).toHaveLength(65)
    expect(isPushEndpoint("https://web.push.apple.com/abc")).toBe(true)
    const device = createECDH("prime256v1")
    device.generateKeys()
    const request = generateRequestDetails({ endpoint: "https://web.push.apple.com/abc", keys: { p256dh: device.getPublicKey("base64url"), auth: randomBytes(16).toString("base64url") } }, "hola", { vapidDetails: { subject: "https://sooosh.vercel.app", ...vapidKeys(secret) } })
    expect(request.headers.Authorization).toContain("vapid t=")
    for (const bad of ["http://web.push.apple.com/a", "https://evil.com/a", "https://push.apple.com.evil.com/a", "https://localhost/a"]) expect(isPushEndpoint(bad)).toBe(false)
  })
})
