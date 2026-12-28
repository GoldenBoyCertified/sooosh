// Genera los íconos de la app (Juan, 28-dic-2026: usa su diseño de Figma, ver `tile` más abajo).
//   node scripts/make-icons.mjs
// Salen: public/icons/icon-192.png, icon-512.png (cualquier uso), icon-maskable-512.png (Android lo recorta) y app/apple-icon.png
// (iOS lo redondea solo: cuadrado completo, sin transparencia). Diseño de Figma de borde a borde. También exporta el logo suelto para las pantallas de arranque.
import { createRequire } from "node:module"
import { readFileSync, readdirSync } from "node:fs"
const req = createRequire(import.meta.url)
const dir = readdirSync("node_modules/.pnpm").find((d) => d.startsWith("sharp@"))
const sharp = req(`${process.cwd()}/node_modules/.pnpm/${dir}/node_modules/sharp`)

const src = readFileSync("components/brand/logo.tsx", "utf8")
const grab = (name) => {
  const m = src.match(new RegExp(`const ${name} =\\s*\\n?\\s*"([^"]+)"`))
  if (!m) throw new Error(`no encontré ${name} en logo.tsx`)
  return m[1]
}
const SILHOUETTE = grab("SILHOUETTE")
const PIECES = [...src.slice(src.indexOf("const PIECES")).split("]")[0].matchAll(/"([^"]+)"/g)].map((m) => m[1])
const BURST = [SILHOUETTE, ...PIECES].join("")

export const logoSvg = (px, color) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="${px}" height="${px}"><defs><mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="40" height="40"><rect width="40" height="40" fill="white"/><path d="${BURST}" fill="black" fill-rule="evenodd"/></mask></defs><path d="${SILHOUETTE}" fill="${color}" mask="url(#m)"/></svg>`

/**
 * El ícono de la app sale del diseño de Juan en Figma (28-dic-2026, «0bby», cuadro 542:1664: rojo con «Sooosh» en negro, las letras se salen del cuadro a propósito), guardado
 * a 1024 px en `scripts/assets/app-icon-1024.png`. Se reduce a cada tamaño, sin transparencia y sin márgenes extra (iOS y Android ponen las esquinas).
 */
export async function tile(size) {
  return sharp("scripts/assets/app-icon-1024.png").resize(size, size, { kernel: "lanczos3" }).removeAlpha().png({ compressionLevel: 9 })
}

if (process.argv[1].endsWith("make-icons.mjs")) {
  await (await tile(192)).toFile("public/icons/icon-192.png")
  await (await tile(512)).toFile("public/icons/icon-512.png")
  await (await tile(512)).toFile("public/icons/icon-maskable-512.png")
  await (await tile(180)).toFile("app/apple-icon.png")
  console.log("íconos listos")
}
