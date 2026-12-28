// Genera los íconos de la app (Juan, 28-dic-2026: «el ícono debe ser nuestro logo en versión cromática: fondo blanco y lo de adentro del color del fondo de la app»).
//   node scripts/make-icons.mjs
// Salen: public/icons/icon-192.png, icon-512.png (cualquier uso), icon-maskable-512.png (Android recorta: el logo cabe en la zona segura central del 60 %) y app/apple-icon.png
// (iOS lo redondea solo: cuadrado completo, sin transparencia). Fondo blanco y logo en el fondo de la app (#0a0a0a). También exporta el logo suelto para las pantallas de arranque.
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

export async function tile(size, share) {
  const logo = Math.round(size * share)
  const buf = await sharp(Buffer.from(logoSvg(logo * 2, "#0a0a0a"))).resize(logo).png().toBuffer()
  return sharp({ create: { width: size, height: size, channels: 3, background: "#ffffff" } }).composite([{ input: buf, gravity: "centre" }]).removeAlpha().png({ compressionLevel: 9 })
}

if (process.argv[1].endsWith("make-icons.mjs")) {
  await (await tile(192, 0.6)).toFile("public/icons/icon-192.png")
  await (await tile(512, 0.6)).toFile("public/icons/icon-512.png")
  await (await tile(512, 0.5)).toFile("public/icons/icon-maskable-512.png")
  await (await tile(180, 0.6)).toFile("app/apple-icon.png")
  console.log("íconos listos")
}
