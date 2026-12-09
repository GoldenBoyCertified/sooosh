import { describe, expect, it } from "vitest"
import { DEFAULT_EXTENSION_PREFS, parseExtensionPrefs, parseExtensionPrefsRequest } from "@/lib/extension/prefs"

describe("preferencias de la extensión de formularios", () => {
  it("todo apagado por defecto", () => {
    expect(DEFAULT_EXTENSION_PREFS).toEqual({ showSend: false, autoAccept: false })
    expect(parseExtensionPrefs(null)).toEqual({ showSend: false, autoAccept: false })
    expect(parseExtensionPrefs(undefined)).toEqual({ showSend: false, autoAccept: false })
  })
  it("solo un «true» explícito enciende algo; lo demás queda apagado", () => {
    expect(parseExtensionPrefs({ showSend: true, autoAccept: false })).toEqual({ showSend: true, autoAccept: false })
    expect(parseExtensionPrefs({ showSend: "true", autoAccept: 1 })).toEqual({ showSend: false, autoAccept: false })
    expect(parseExtensionPrefs("x")).toEqual({ showSend: false, autoAccept: false })
  })
  it("la petición de guardado es estricta: las dos claves y solo booleanos", () => {
    expect(parseExtensionPrefsRequest({ showSend: true, autoAccept: true })).toEqual({ showSend: true, autoAccept: true })
    expect(parseExtensionPrefsRequest({ showSend: true })).toBeNull()
    expect(parseExtensionPrefsRequest({ showSend: "sí", autoAccept: false })).toBeNull()
    expect(parseExtensionPrefsRequest(null)).toBeNull()
  })
  it("ignora claves de más (no se guarda nada que no sea una preferencia)", () => {
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: true, cv: "dato", email: "x@y.z" })).toEqual({ showSend: false, autoAccept: true })
  })
})
