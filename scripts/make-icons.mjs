// Genera los íconos de la app (Juan, 28-dic-2026: debe verse IGUAL que el logo de dentro de la app, sin zoom ni recortes, llenando todo el ícono).
//   node scripts/make-icons.mjs
// Salen: public/icons/icon-192.png, icon-512.png (cualquier uso), icon-maskable-512.png (Android lo recorta) y app/apple-icon.png
// (iOS lo redondea solo: cuadrado completo, sin transparencia). Logo exacto de la app, de borde a borde. También exporta el logo suelto para las pantallas de arranque.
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
 * El logo EXACTO de la app (components/brand/logo.tsx): cuadrado redondeado blanco con el sol de rayos recortado en el oscuro de la app, a tamaño completo y sin zoom ni recortes,
 * llenando todo el ícono (Juan, 28-dic-2026: el acercamiento del sol «se ve desproporcionado»; debe verse igual que el logo de dentro de la app). Las esquinas las redondea iOS/Android,
 * por eso el fondo de las cuatro esquinas también es blanco.
 */
export async function tile(size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" width="${size}" height="${size}"><rect width="40" height="40" fill="#fafafa"/><path d="${BURST}" fill="#0a0a0a" fill-rule="evenodd"/></svg>`
  return sharp(Buffer.from(svg), { density: 300 }).resize(size, size).removeAlpha().png({ compressionLevel: 9 })
}

if (process.argv[1].endsWith("make-icons.mjs")) {
  await (await tile(192)).toFile("public/icons/icon-192.png")
  await (await tile(512)).toFile("public/icons/icon-512.png")
  await (await tile(512)).toFile("public/icons/icon-maskable-512.png")
  await (await tile(180)).toFile("app/apple-icon.png")
  console.log("íconos listos")
}
