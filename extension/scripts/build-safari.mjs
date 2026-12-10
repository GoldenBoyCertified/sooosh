// Compila la extensión para Safari (macOS) sin cuenta de pago: convierte `extension/dist` con el convertidor de Apple y compila la app contenedora
// con firma ad hoc. Resultado: extension/safari/build/Build/Products/Debug/Sooosh.app. Abrirla registra la extensión en Safari.
//   pnpm build:safari            (construye la extensión real y la convierte)
//   pnpm build:safari -- --open  (además abre la app para registrarla)
// Para usarla: Safari → Ajustes → Avanzado → «Mostrar funciones para desarrolladores web» → Desarrollador → «Permitir extensiones sin firmar»
// (se desactiva cada vez que se cierra Safari), y luego Ajustes → Extensiones → activar «Sooosh» y conceder el permiso a los sitios.
import { execFileSync } from "node:child_process"
import { rmSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const here = path.dirname(fileURLToPath(import.meta.url))
const ext = path.join(here, "..")
const root = path.join(ext, "..")
const out = path.join(ext, "safari")
const NAME = "Sooosh"
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: ["ignore", "inherit", "inherit"], cwd: root, ...opts })

run("node", [path.join(here, "build.mjs")])
rmSync(out, { recursive: true, force: true })
run("xcrun", [
  "safari-web-extension-converter", path.join(ext, "dist"),
  "--project-location", out, "--app-name", NAME, "--bundle-identifier", `com.sooosh.${NAME}`,
  "--macos-only", "--swift", "--no-open", "--no-prompt", "--copy-resources",
])
const project = path.join(out, NAME, `${NAME}.xcodeproj`)
run("xcodebuild", [
  "-project", project, "-scheme", NAME, "-configuration", "Debug", "-derivedDataPath", path.join(out, "build"),
  "CODE_SIGN_IDENTITY=-", "CODE_SIGNING_ALLOWED=YES", "CODE_SIGN_STYLE=Manual", "DEVELOPMENT_TEAM=", "-quiet", "build",
])
const app = path.join(out, "build", "Build", "Products", "Debug", `${NAME}.app`)
console.log(`Listo: ${path.relative(root, app)}`)
if (process.argv.includes("--open")) run("open", [app])
