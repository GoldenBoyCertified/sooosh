// Empaqueta la extensión real para subirla a las tiendas: extension/store/sooosh-extension-<versión>.zip (carpeta ignorada por git).
//   pnpm package:extension
import { execFileSync } from "node:child_process"
import { mkdirSync, readFileSync, rmSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ext = path.join(path.dirname(fileURLToPath(import.meta.url)), "..")
execFileSync("node", [path.join(ext, "scripts", "build.mjs")], { stdio: "inherit" })
const { version } = JSON.parse(readFileSync(path.join(ext, "manifest.json"), "utf8"))
const out = path.join(ext, "store")
mkdirSync(out, { recursive: true })
const zip = path.join(out, `sooosh-extension-${version}.zip`)
rmSync(zip, { force: true })
// Sin la copia del manifiesto de desarrollo y sin archivos del sistema.
execFileSync("zip", ["-r", "-q", zip, ".", "-x", "manifest.source.json", "-x", "*.DS_Store", "-x", "probe.*"], { cwd: path.join(ext, "dist"), stdio: "inherit" })
console.log(`Listo: ${path.relative(path.join(ext, ".."), zip)}`)
