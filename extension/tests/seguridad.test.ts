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
    if (statSync(p).isDirectory()) return n === "dist" || n === "dist-test" || n === "node_modules" || n === "tests" || n === "e2e" || n.startsWith("spike") || n === "fixtures" ? [] : sources(p)
    return /\.(ts|mts|js|mjs)$/.test(n) && !n.endsWith(".d.ts") ? [p] : []
  })
const code = (file: string) =>
  readFileSync(file, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")

describe("la extensión solo envía un formulario con un clic de la persona", () => {
  const files = ["core", "src", "panel"].flatMap((d) => sources(path.join(ext, d)))
  const rel = (f: string) => path.relative(ext, f)
  test("hay código que revisar", () => expect(files.length).toBeGreaterThan(8))

  test("ningún submit() ni requestSubmit() en ninguna parte", () => {
    for (const f of files) {
      expect(code(f), rel(f)).not.toMatch(/\.submit\s*\(/)
      expect(code(f), rel(f)).not.toMatch(/requestSubmit/)
    }
  })
  test("solo `core/submit.ts` selecciona botones de enviar (el resto solo los excluye)", () => {
    for (const f of files.filter((x) => rel(x) !== path.join("core", "submit.ts"))) {
      expect(code(f), rel(f)).not.toMatch(/(?<!:not\()\[type=["']?submit/) // seleccionar un botón de enviar; excluirlo (:not([type=submit])) está bien
      expect(code(f), rel(f)).not.toMatch(/type\s*===?\s*["']submit["']/)
    }
  })
  test("los únicos `.click()` son marcar una casilla aceptada (fill.ts) y el envío (submit.ts)", () => {
    const hits = files.filter((f) => /\.click\s*\(/.test(code(f))).map(rel)
    expect(hits).toEqual([path.join("core", "fill.ts"), path.join("core", "submit.ts")])
  })
  test("el envío exige un clic REAL de una persona: `isTrusted` se comprueba antes de pulsar", () => {
    const c = code(path.join(ext, "core", "submit.ts"))
    const check = c.indexOf("isTrusted !== true")
    const click = c.indexOf("c.el.click()")
    expect(check).toBeGreaterThan(-1)
    expect(click).toBeGreaterThan(check)
  })
  test("el envío solo se invoca desde el controlador del botón «Enviar» del widget, pasándole el evento", () => {
    const callers = files.filter((f) => /\bsubmitNow\s*\(/.test(code(f)) && rel(f) !== path.join("core", "submit.ts")).map(rel)
    expect(callers).toEqual([path.join("src", "content.ts")])
    expect(code(path.join(ext, "src", "content.ts"))).toMatch(/submitNow\(\s*\w+\s*,\s*ev\s*\)/)
  })
  test("la extensión no hace ninguna llamada de red (lo que promete la política de privacidad)", () => {
    for (const f of files) expect(code(f), rel(f)).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|new\s+WebSocket|EventSource/)
  })
  test("el «Enviar» no aparece si la persona no lo activó (preferencia `showSend`)", () => {
    expect(code(path.join(ext, "src", "content.ts"))).toMatch(/prefs\.showSend/)
  })
})

describe("el panel", () => {
  const toast = code(path.join(ext, "panel", "panel.ts"))
  test("no escribe colores: ni hexadecimales ni rgb()/hsl()/oklch() literales", () => {
    expect(toast).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(toast).not.toMatch(/\b(rgb|rgba|hsl|hsla|oklch)\s*\(/)
  })
  test("usa los tokens de la app", () => {
    expect(toast).toMatch(/var\(--primary\)/)
    expect(toast).toMatch(/var\(--primary-foreground\)/)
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

describe("robustez del servicio de fondo", () => {
  test("el script no espera sin límite al servicio de fondo: pide con tiempo máximo y un reintento", () => {
    const c = code(path.join(ext, "src", "content.ts"))
    expect(c).toMatch(/async function ask</)
    expect(c).toMatch(/Promise\.race/)
    expect(c).not.toMatch(/await chrome\.runtime\.sendMessage\(\{ type: "get" \}\)/)
  })
})
