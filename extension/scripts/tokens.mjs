// Genera los colores y el radio del panel de la extensión a partir de los tokens de la app (app/globals.css, tema oscuro).
// Regla de CLAUDE.md (cuarta excepción a «solo shadcn», 5-dic-2026): el CSS del panel se GENERA desde los tokens, no se escribe a mano ni se inventan colores.
// Una prueba comprueba que extension/panel/tokens.generated.ts coincide con lo que sale de globals.css.
const WANTED = ["background", "foreground", "card", "card-foreground", "border", "muted-foreground", "primary", "primary-foreground", "destructive"]

// Tokens documentados que solo usa el panel (docs/DESIGN-TOKENS.md): `success`, el verde de «hecho» que pidió Juan el 8-dic-2026.
const EXTRA = { success: "oklch(0.6 0.16 150)" }

function block(css, selector) {
  const m = new RegExp(`${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`, "s").exec(css)
  if (!m) throw new Error(`No encontré ${selector} en globals.css`)
  const vars = {}
  for (const v of m[1].matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) vars[v[1]] = v[2].trim()
  return vars
}

export function readTokens(globalsCss) {
  const dark = block(globalsCss, ".dark")
  const root = block(globalsCss, ":root")
  const out = {}
  for (const k of WANTED) {
    if (!dark[k]) throw new Error(`Falta el token --${k} en el tema oscuro`)
    out[k] = dark[k]
  }
  if (!root.radius) throw new Error("Falta el token --radius")
  out.radius = root.radius
  Object.assign(out, EXTRA)
  return out
}

export function tokensTs(globalsCss) {
  const t = readTokens(globalsCss)
  const css = ":host{" + Object.entries(t).map(([k, v]) => `--${k}:${v}`).join(";") + "}"
  return `// GENERADO por extension/scripts/build.mjs a partir de app/globals.css (tema oscuro). No editar a mano: una prueba comprueba que coincide.\nexport const PANEL_TOKENS_CSS = ${JSON.stringify(css)}\n`
}
