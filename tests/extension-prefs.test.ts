import { describe, expect, it } from "vitest"
import { DEFAULT_EXTENSION_PREFS, parseExtensionPrefs, parseExtensionPrefsRequest } from "@/lib/extension/prefs"

describe("preferencias de la extensión de formularios", () => {
  it("todo apagado por defecto", () => {
    expect(DEFAULT_EXTENSION_PREFS).toEqual({ showSend: false, autoAccept: false, englishLevel: null, github: null })
    expect(parseExtensionPrefs(null)).toEqual({ showSend: false, autoAccept: false, englishLevel: null, github: null })
    expect(parseExtensionPrefs(undefined)).toEqual({ showSend: false, autoAccept: false, englishLevel: null, github: null })
  })
  it("solo un «true» explícito enciende algo; lo demás queda apagado", () => {
    expect(parseExtensionPrefs({ showSend: true, autoAccept: false })).toEqual({ showSend: true, autoAccept: false, englishLevel: null, github: null })
    expect(parseExtensionPrefs({ showSend: "true", autoAccept: 1 })).toEqual({ showSend: false, autoAccept: false, englishLevel: null, github: null })
    expect(parseExtensionPrefs("x")).toEqual({ showSend: false, autoAccept: false, englishLevel: null, github: null })
  })
  it("la petición de guardado es estricta: las dos claves y solo booleanos", () => {
    expect(parseExtensionPrefsRequest({ showSend: true, autoAccept: true })).toEqual({ showSend: true, autoAccept: true, englishLevel: null, github: null })
    expect(parseExtensionPrefsRequest({ showSend: true })).toBeNull()
    expect(parseExtensionPrefsRequest({ showSend: "sí", autoAccept: false })).toBeNull()
    expect(parseExtensionPrefsRequest(null)).toBeNull()
  })
  it("ignora claves de más (no se guarda nada que no sea una preferencia)", () => {
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: true, cv: "dato", email: "x@y.z" })).toEqual({ showSend: false, autoAccept: true, englishLevel: null, github: null })
  })
  it("el nivel de inglés es opcional y solo acepta la escala A1–C2", () => {
    expect(parseExtensionPrefs({ showSend: false, autoAccept: false, englishLevel: "B2" }).englishLevel).toBe("B2")
    expect(parseExtensionPrefs({ englishLevel: "avanzado" }).englishLevel).toBeNull()
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, englishLevel: "C1" })).toEqual({ showSend: false, autoAccept: false, englishLevel: "C1", github: null })
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, englishLevel: null, github: null })?.englishLevel).toBeNull()
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, englishLevel: "D9" })).toBeNull()
  })
  it("el perfil de GitHub acepta usuario, @usuario o enlace, y se guarda como enlace; lo que no es un usuario se rechaza", () => {
    for (const t of ["juan-b", "@juan-b", "github.com/juan-b", "https://github.com/juan-b/", "https://www.github.com/juan-b?tab=repositories"]) {
      expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, github: t })?.github, t).toBe("https://github.com/juan-b")
    }
    expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, github: "" })?.github).toBeNull()
    for (const t of ["-malo", "dos palabras", "https://gitlab.com/juan", "a".repeat(40), "https://github.com/"]) expect(parseExtensionPrefsRequest({ showSend: false, autoAccept: false, github: t }), t).toBeNull()
    expect(parseExtensionPrefs({ github: "https://github.com/juan-b" }).github).toBe("https://github.com/juan-b")
    expect(parseExtensionPrefs({ github: "basura de texto" }).github).toBeNull()
  })
})
