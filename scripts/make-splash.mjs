// Genera las pantallas de arranque de iOS (fondo oscuro del tema + logo al centro) en public/splash/ y la lista para app/layout.tsx.
//   node scripts/make-splash.mjs
import { createRequire } from "node:module"
import { readdirSync, writeFileSync } from "node:fs"
import { logoSvg } from "./make-icons.mjs"
const req = createRequire(import.meta.url)
const dir = readdirSync("node_modules/.pnpm").find((d) => d.startsWith("sharp@"))
const sharp = req(`${process.cwd()}/node_modules/.pnpm/${dir}/node_modules/sharp`)
// [ancho pt, alto pt, escala]
const DEVICES = [[440, 956, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2]]
const list = []
for (const [w, h, r] of DEVICES) {
  const W = w * r, H = h * r, name = `${W}x${H}.png`
  const side = Math.round(W * 0.24)
  const logo = await sharp(Buffer.from(logoSvg(side * 2, "#fafafa"))).resize(side).png().toBuffer()
  await sharp({ create: { width: W, height: H, channels: 4, background: "#0a0a0a" } }).composite([{ input: logo, gravity: "centre" }]).png({ compressionLevel: 9 }).toFile(`public/splash/${name}`)
  list.push({ url: `/splash/${name}`, media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${r}) and (orientation: portrait)` })
}
writeFileSync("lib/pwa-splash.ts", `// Generado por scripts/make-splash.mjs: no se edita a mano.\nexport const SPLASH = ${JSON.stringify(list, null, 2)}\n`)
console.log(list.length, "pantallas")
