// Genera los íconos de la app (Juan, 28-dic-2026, aclarado tres veces: fondo oscuro de la app y el «sol» del logo —círculo con rayos— en blanco, ampliado hasta los bordes).
//   node scripts/make-icons.mjs
// Salen: public/icons/icon-192.png, icon-512.png (cualquier uso), icon-maskable-512.png (Android lo recorta) y app/apple-icon.png
// (iOS lo redondea solo: cuadrado completo, sin transparencia). Fondo #0a0a0a y sol blanco (#fafafa) hasta los bordes. También exporta el logo suelto para las pantallas de arranque.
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
 * El «sol» del logo (el círculo con los 12 rayos) en blanco sobre el oscuro de la app, AMPLIADO hasta que sus rayos llegan a los bordes del ícono (Juan, 28-dic-2026, aclarado tres veces).
 * El sol está centrado en (20, 21.5) del dibujo de 40 × 40 y su rayo más corto (el de arriba) llega a y = 10,9: se recorta una ventana cuadrada centrada en el sol cuya mitad
 * mide justo esa distancia, así el rayo de arriba toca el borde y los demás lo cruzan (los recorta el borde). Es la misma ventana en todos los tamaños.
 */
const HUB = { x: 20, y: 21.5 }
const TOP_TIP = 10.9
const HALF = HUB.y - TOP_TIP
export async function tile(size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${HUB.x - HALF} ${HUB.y - HALF} ${HALF * 2} ${HALF * 2}" width="${size}" height="${size}"><rect x="-50" y="-50" width="140" height="140" fill="#0a0a0a"/><path d="${BURST}" fill="#fafafa" fill-rule="evenodd" clip-path="url(#c)"/><defs><clipPath id="c"><path d="${SILHOUETTE}"/></clipPath></defs></svg>`
  return sharp(Buffer.from(svg), { density: 300 }).resize(size, size).removeAlpha().png({ compressionLevel: 9 })
}

if (process.argv[1].endsWith("make-icons.mjs")) {
  await (await tile(192)).toFile("public/icons/icon-192.png")
  await (await tile(512)).toFile("public/icons/icon-512.png")
  await (await tile(512)).toFile("public/icons/icon-maskable-512.png")
  await (await tile(180)).toFile("app/apple-icon.png")
  console.log("íconos listos")
}
