// Icono «maskable» de Android: fondo a sangre y logo dentro del 60 % central (zona segura), para que el recorte circular o de gota no lo corte.
//   node scripts/make-maskable.mjs
import { createRequire } from "node:module"
import { readdirSync } from "node:fs"
const req = createRequire(import.meta.url)
const dir = readdirSync("node_modules/.pnpm").find((d) => d.startsWith("sharp@"))
const sharp = req(`${process.cwd()}/node_modules/.pnpm/${dir}/node_modules/sharp`)
const logo = await sharp("public/icons/icon-512.png").resize(Math.round(512 * 0.68)).toBuffer()
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#fafafa" } }).composite([{ input: logo, gravity: "centre" }]).png({ compressionLevel: 9 }).toFile("public/icons/icon-maskable-512.png")
console.log("ok")
