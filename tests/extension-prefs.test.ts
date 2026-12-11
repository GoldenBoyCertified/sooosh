import { describe, expect, it } from "vitest"
import { DEFAULT_EXTENSION_PREFS, parseExtensionPrefs, parseExtensionPrefsRequest } from "@/lib/extension/prefs"

describe("preferencias de la extensión de formularios", () => {
  it("todo apagado por defecto", () => {
    expect(DEFAULT_EXTENSION_PREFS).toEqual({ showSend: false, autoAccept: false, englishLevel: null })
    expect(parseExtensionPrefs(null)).toEqual({ showSend: false, autoAccept: false, englishLevel: null })
    expect(parseExtensionPrefs(undefined)).toEqual({ showSend: false, autoAccept: false, englishLevel: null })
  })
  it("solo un «true» explícito enciende algo; lo demás queda apagado", () => {
    expect(parseExtensionPrefs({ showSend: true, autoAccept: false })).toEqual({ showSend: true, autoAccept: false, englishLevel: null })
    expect(parseExtensionPrefs({ showSend: "true", autoAccept: 1 })).toEqual({ showSend: false, autoAccept: false, englishLevel: null })
    expect(parseExtensionPrefs("x")).toEqual({ showSend: false, autoAccept: false, englishLevel: null })
  })
  it("la petición de guardado es estricta: las dos claves y solo booleanos", () => {
    expect(parseExtensionPrefsRequest({ showSend: true, autoAccept: true })).toEqual({ showSend: true, autoAccept: true, englishLevel: null })
    expect(parseExtensionPrefsRequest({ showSend: true })).toBeNull()
    expect(parseExtensionPrefsRequest({ showSend: "sí", autoAccept: false })).toBeNull()
    expect(parseExtensionPrefsRequest(null)).toBeNull()
  })
  it("ignora claves de más (no se guarda nada que no sea una preferencia)", () => {
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: true, cv: "dato", email: "x@y.z" })).toEqual({ showSend: false, autoAccept: true, englishLevel: null })
  })
  it("el nivel de inglés es opcional y solo acepta la escala A1–C2", () => {
    expect(parseExtensionPrefs({ showSend: false, autoAccept: false, englishLevel: "B2" }).englishLevel).toBe("B2")
    expect(parseExtensionPrefs({ englishLevel: "avanzado" }).englishLevel).toBeNull()
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, englishLevel: "C1" })).toEqual({ showSend: false, autoAccept: false, englishLevel: "C1" })
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, englishLevel: null })?.englishLevel).toBeNull()
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, englishLevel: "D9" })).toBeNull()
  })
})
