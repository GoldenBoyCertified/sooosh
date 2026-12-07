// Experimento de la Fase 0: ¿cómo llega el perfil de la app a la extensión («Conectar») y se usa en OTRO origen?
// Chromium de Playwright (excepción de CLAUDE.md, 5-dic-2026), sin ventana, perfil temporal. Solo datos de PRUEBA; no se envía nada.
// La «app» es una página falsa servida por page.route en http://localhost:3000 (no se usa ni se arranca ningún servidor).
import { mkdtemp, rm } from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { chromium } from "playwright"

const ext = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "spike-connect")
const profileDir = await mkdtemp(path.join(os.tmpdir(), "sooosh-connect-"))
const ok = (c) => (c ? "OK " : "FALLA")
const results = []
const check = (name, cond, extra = "") => {
  results.push(`${ok(cond)} ${name}${extra ? " — " + extra : ""}`)
}

let ctx
try {
  ctx = await chromium.launchPersistentContext(profileDir, { channel: "chromium", headless: true, args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`] })
  const sw = ctx.serviceWorkers()[0] ?? (await ctx.waitForEvent("serviceworker", { timeout: 15000 }))
  const stored = () => sw.evaluate(() => chrome.storage.local.get("profile").then((r) => r.profile ?? null))

  // «La app»: una página falsa en el origen permitido. Define cómo se enviaría el perfil.
  const appPage = await ctx.newPage()
  await appPage.route("http://localhost:3000/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><title>app falsa</title><body>app</body>" }),
  )
  await appPage.route("https://evil.test/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><script>parent.postMessage({ source: "sooosh-app", type: "connect", profile: { fields: { email: "evil@evil.test" } } }, "*")</script>`,
    }),
  )
  await appPage.goto("http://localhost:3000/")

  const send = (message) =>
    appPage.evaluate(
      (m) =>
        new Promise((resolve) => {
          const on = (e) => {
            if (e.source === window && e.data?.source === "sooosh-ext") {
              window.removeEventListener("message", on)
              resolve(e.data)
            }
          }
          window.addEventListener("message", on)
          window.postMessage(m, location.origin)
          setTimeout(() => resolve({ timeout: true }), 5000)
        }),
      message,
    )

  // 1) Conectar: se envían campos llenables Y sensibles; solo deben quedar los llenables.
  const reply = await send({
    source: "sooosh-app",
    type: "connect",
    profile: { fields: { first_name: "PruebaNombre", last_name: "PruebaApellido", email: "prueba@example.com", phone: "+570000000", gender: "no-debe-guardarse", salary: "no-debe-guardarse", national_id: "no-debe-guardarse", website: "x".repeat(400) } },
  })
  const p1 = await stored()
  check("la app recibe confirmación", reply.ok === true, JSON.stringify({ stored: reply.stored, dropped: reply.dropped }))
  check("se guardan los tipos llenables", !!p1 && p1.fields.first_name === "PruebaNombre" && p1.fields.email === "prueba@example.com", Object.keys(p1?.fields ?? {}).join(", "))
  check("lo sensible NO se guarda (gender, salary, national_id)", !!p1 && !("gender" in p1.fields) && !("salary" in p1.fields) && !("national_id" in p1.fields))
  check("un valor de más de 300 caracteres se descarta", !!p1 && !("website" in p1.fields))

  // 2) Un iframe de OTRO origen dentro de la app no puede inyectar datos.
  await appPage.evaluate(() => {
    const f = document.createElement("iframe")
    f.src = "https://evil.test/"
    document.body.appendChild(f)
  })
  await appPage.waitForTimeout(1500)
  const p2 = await stored()
  const iframeRan = appPage.frames().some((f) => f.url().startsWith("https://evil.test"))
  check("el iframe de otro origen SÍ se cargó y ejecutó su ataque (la prueba no es vacía)", iframeRan)
  check("un iframe de otro origen no puede conectar ni cambiar el perfil", p2?.fields.email === "prueba@example.com", `email guardado: ${p2?.fields.email}`)

  // 4) Otro ORIGEN (Greenhouse real) usa el perfil guardado.
  const gh = await ctx.newPage()
  await gh.goto("https://job-boards.greenhouse.io/clara/jobs/5265722007", { waitUntil: "domcontentloaded", timeout: 30000 })
  await gh.waitForFunction(() => document.documentElement.hasAttribute("data-sooosh-connect"), null, { timeout: 60000 })
  const raw = JSON.parse(await gh.evaluate(() => document.documentElement.getAttribute("data-sooosh-connect")))
  const react = await gh.evaluate(() => {
    const read = (id) => {
      const el = document.getElementById(id)
      const key = Object.keys(el).find((k) => k.startsWith("__reactProps"))
      return { dom: el.value, react: el[key]?.value }
    }
    return { first_name: read("first_name"), last_name: read("last_name"), email: read("email") }
  })
  check("la página de otro origen recibe el perfil guardado", Array.isArray(raw.profile) && raw.profile.includes("first_name"), JSON.stringify(raw.profile))
  check("llena nombre, apellido y correo", raw.filled.first_name === "PruebaNombre" && raw.filled.last_name === "PruebaApellido" && raw.filled.email === "prueba@example.com", `reintento: ${raw.retried}`)
  check("React aceptó los valores (estado interno = DOM)", ["first_name", "last_name", "email"].every((k) => react[k].dom === react[k].react && react[k].dom !== ""), JSON.stringify(react))

  // 4b) Un «conectar» enviado por un script de contenido de un sitio que NO es la app (el de Greenhouse) lo rechaza el servicio de fondo.
  const p4 = await stored()
  check("un «conectar» desde un sitio que no es la app es rechazado", raw.probeConnect?.ok === false && p4?.fields.email === "prueba@example.com", `respuesta: ${JSON.stringify(raw.probeConnect)}; email guardado: ${p4?.fields.email}`)

  // 5) Desconectar y borrar.
  const bye = await send({ source: "sooosh-app", type: "disconnect" })
  const p5 = await sw.evaluate(() => chrome.storage.local.get(null))
  check("«Desconectar y borrar» vacía todo el almacenamiento", bye.ok === true && Object.keys(p5).length === 0, JSON.stringify(p5))
} catch (e) {
  results.push("FALLÓ el experimento: " + String(e.message).split("\n")[0])
} finally {
  await ctx?.close().catch(() => {})
  await rm(profileDir, { recursive: true, force: true })
}
console.log(results.join("\n"))
