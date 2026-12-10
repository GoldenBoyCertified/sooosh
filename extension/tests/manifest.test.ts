/** El manifiesto sirve igual para Chrome y Safari: íconos que existen y patrones que Safari acepta. */
import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, test } from "vitest"

const ext = path.join(__dirname, "..")
const manifest = JSON.parse(readFileSync(path.join(ext, "manifest.json"), "utf8"))

describe("manifiesto", () => {
  test("todos los íconos declarados existen", () => {
    const icons = [...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon)] as string[]
    expect(icons.length).toBeGreaterThanOrEqual(4)
    for (const i of icons) expect(existsSync(path.join(ext, i)), i).toBe(true)
  })
  test("ningún patrón lleva puerto: con un puerto Safari nunca pide el permiso del sitio (medido el 7-dic-2026)", () => {
    for (const cs of manifest.content_scripts) for (const m of cs.matches) expect(m, m).not.toMatch(/^https?:\/\/[^/]+:\d+\//)
  })
  test("solo pide los permisos que usa", () => {
    expect([...manifest.permissions].sort()).toEqual(["activeTab", "scripting", "storage"])
    expect(manifest.host_permissions).toBeUndefined()
  })
})
