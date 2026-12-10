// Genera los íconos de la extensión (16, 32, 48, 128 px) a partir del logo de Sooosh (el mismo dibujo del panel).
// Usa el Chromium de Playwright solo para dibujar el SVG en una página en blanco; no abre ninguna página real.
//   node extension/scripts/icons.mjs
import { mkdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const here = path.dirname(fileURLToPath(import.meta.url))
const out = path.join(here, "..", "icons")
const src = readFileSync(path.join(here, "..", "panel", "logo.ts"), "utf8")
const silhouette = /LOGO_SILHOUETTE = "([^"]+)"/.exec(src)[1]
const pieces = [...src.matchAll(/^\s+"(M[^"]+)",$/gm)].map((m) => m[1])
const svg = (size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="${size}" height="${size}"><path d="${silhouette}" fill="#000"/><path d="${[silhouette, ...pieces].join("")}" fill="#fff" fill-rule="evenodd"/></svg>`

mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
try {
  for (const size of [16, 32, 48, 128]) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
    await page.setContent(`<body style="margin:0;background:transparent">${svg(size)}</body>`)
    await page.screenshot({ path: path.join(out, `icon-${size}.png`), omitBackground: true })
    await page.close()
  }
} finally {
  await browser.close()
}
console.log("Íconos en extension/icons")
