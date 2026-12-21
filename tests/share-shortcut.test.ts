import { describe, expect, it } from "vitest"
import { KEY_FORMAT, hashKey, newKey } from "@/lib/share-key"
import { shareReply } from "@/lib/share-reply"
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
