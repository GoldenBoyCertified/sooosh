/**
 * Pruebas de seguridad del código de la extensión que no necesitan un navegador.
 *  - NUNCA se envía un formulario (principio 2 del plan): ningún `submit()`, `requestSubmit()` ni clic sobre un botón de enviar.
 *  - El panel no inventa colores: salen de los tokens de la app (cuarta excepción a «solo shadcn»).
 *  - Lo que la página cuenta (etiquetas) nunca se inserta como HTML en el panel.
 */
import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { describe, expect, test } from "vitest"
import { tokensTs } from "../scripts/tokens.mjs"

const ext = path.join(__dirname, "..")
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n)
    if (statSync(p).isDirectory()) return n === "dist" || n === "node_modules" || n === "tests" || n === "e2e" || n.startsWith("spike") || n === "fixtures" ? [] : sources(p)
    return /\.(ts|mts|js|mjs)$/.test(n) && !n.endsWith(".d.ts") ? [p] : []
  })
const code = (file: string) =>
  readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

describe("la extensión nunca envía un formulario", () => {
  const files = ["core", "src", "panel"].flatMap((d) => sources(path.join(ext, d)))
  test("hay código que revisar", () => expect(files.length).toBeGreaterThan(8))
  test("ningún submit(), requestSubmit() ni clic sobre un botón de enviar", () => {
    for (const f of files) {
      const c = code(f)
      expect(c, f).not.toMatch(/\.submit\s*\(/)
      expect(c, f).not.toMatch(/requestSubmit/)
      expect(c, f).not.toMatch(/(?<!:not\()\[type=["']?submit/) // seleccionar un botón de enviar; excluirlo (:not([type=submit])) está bien
      expect(c, f).not.toMatch(/type\s*===?\s*["']submit["']/)
    }
  })
  test("el único `.click()` del núcleo es el de marcar una casilla que la persona aceptó", () => {
    const hits = files.filter((f) => /\.click\s*\(/.test(code(f))).map((f) => path.relative(ext, f))
    expect(hits).toEqual([path.join("core", "fill.ts")])
  })
})

describe("el panel", () => {
  const toast = code(path.join(ext, "panel", "toast.ts"))
  test("no escribe colores: ni hexadecimales ni rgb()/hsl()/oklch() literales", () => {
    expect(toast).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(toast).not.toMatch(/\b(rgb|rgba|hsl|hsla|oklch)\s*\(/)
  })
  test("usa los tokens de la app", () => {
    expect(toast).toMatch(/var\(--card\)/)
    expect(toast).toMatch(/var\(--border\)/)
    expect(toast).toMatch(/var\(--radius\)/)
  })
  test("nunca inserta HTML de la página: nada de innerHTML ni insertAdjacentHTML", () => {
    expect(toast).not.toMatch(/innerHTML|insertAdjacentHTML|outerHTML/)
  })
  test("los tokens generados coinciden con app/globals.css (tema oscuro)", () => {
    const generated = readFileSync(path.join(ext, "panel", "tokens.generated.ts"), "utf8")
    expect(generated).toBe(tokensTs(readFileSync(path.join(ext, "..", "app", "globals.css"), "utf8")))
  })
})
