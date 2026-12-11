// Construye la extensión en extension/dist (cargable en Chrome como «extensión sin empaquetar»). La versión de PRUEBAS va a extension/dist-test, para que las pruebas
// nunca pisen la carpeta que se carga en Chrome (antes la sobrescribían con una versión con permisos de más y ganchos de prueba).
//   node extension/scripts/build.mjs          versión real
//   node extension/scripts/build.mjs --test   versión de pruebas (host_permissions y gancho para que Playwright dispare lo del botón; NUNCA se publica)
import { execFileSync } from "node:child_process"
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { tokensTs } from "./tokens.mjs"

const here = path.dirname(fileURLToPath(import.meta.url))
const ext = path.join(here, "..")
const root = path.join(ext, "..")
const test = process.argv.includes("--test")
const dist = path.join(ext, test ? "dist-test" : "dist")

// 1) Los colores del panel salen de los tokens de la app.
writeFileSync(path.join(ext, "panel", "tokens.generated.ts"), tokensTs(readFileSync(path.join(root, "app", "globals.css"), "utf8")))

// 2) Un archivo por entrada.
rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })
for (const entry of ["background", "bridge", "content"]) {
  execFileSync("pnpm", ["exec", "vite", "build", "--config", path.join(ext, "vite.config.mts")], {
    cwd: root,
    env: { ...process.env, EXT_ENTRY: entry, EXT_TEST: test ? "1" : "0", EXT_OUT: test ? "dist-test" : "dist" },
    stdio: ["ignore", "ignore", "inherit"],
  })
}

// 3) El manifiesto. En la versión de pruebas se añade el permiso de sitios para que `executeScript` funcione sin pulsar el botón.
const manifest = JSON.parse(readFileSync(path.join(ext, "manifest.json"), "utf8"))
if (test) manifest.host_permissions = ["http://*/*", "https://*/*"]
writeFileSync(path.join(dist, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n")
copyFileSync(path.join(ext, "manifest.json"), path.join(dist, "manifest.source.json"))
cpSync(path.join(ext, "icons"), path.join(dist, "icons"), { recursive: true })
// Solo en la versión de pruebas: una página de la extensión desde la que se puede enviar mensajes a mano, para comprobar que el servicio de fondo
// rechaza un «conectar» que NO viene de la app (la segunda barrera; la primera es que el puente solo se inyecta en los orígenes de la app).
if (test) {
  writeFileSync(path.join(dist, "probe.html"), '<!doctype html><meta charset="utf-8"><title>sonda</title><script src="probe.js"></script>\n')
  writeFileSync(path.join(dist, "probe.js"), "window.probe = (message) => chrome.runtime.sendMessage(message)\n")
}
console.log(`Extensión ${test ? "(versión de pruebas) " : ""}construida en ${path.relative(root, dist)}`)
