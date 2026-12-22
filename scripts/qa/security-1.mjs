// QA de seguridad, parte 1: acceso por ruta (sin sesión, con sesión normal, con entradas basura). node --env-file=.env.local scripts/qa/security-1.mjs
import { readFileSync } from "node:fs"
import { makeUser, call, check, cleanup, summary } from "./lib.mjs"

const policy = [...readFileSync("lib/auth/api-policy.ts", "utf8").matchAll(/\{ route: "([^"]+)", access: "(\w+)"/g)].map((m) => ({ route: m[1], access: m[2] }))
const concrete = (r) => r.replace(/\[id\]/g, "00000000-0000-0000-0000-000000000000")
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"]
try {
  const a = await makeUser("a")
  // 1. Sin sesión: toda ruta no pública responde 401 en JSON, con cualquier método.
  for (const { route, access } of policy) {
    for (const m of METHODS) {
      const r = await call(null, m, concrete(route), m === "GET" || m === "DELETE" ? {} : { body: {} })
      if (access === "publica") check(`pública ${m} ${route} no revienta`, r.status < 500, String(r.status))
      else check(`sin sesión ${m} ${route} → 401`, r.status === 401, String(r.status))
    }
  }
  // 2. Rutas de administración con una cuenta normal: nunca 200.
  for (const { route } of policy.filter((p) => p.access === "admin")) {
    for (const m of ["GET", "POST", "DELETE"]) {
      const r = await call(a, m, concrete(route), m === "POST" ? { body: {} } : {})
      check(`admin ${m} ${route} con cuenta normal → 401/403/405`, [401, 403, 405].includes(r.status), String(r.status))
    }
  }
  // 3. Rutas con sesión y entradas basura: jamás un 500 ni un volcado de error técnico.
  const garbage = [{ raw: "" }, { raw: "{" }, { body: [] }, { body: null }, { body: { url: 5, id: {}, text: ["x"], urls: "no" } }, { body: { url: "x".repeat(20000), text: "y".repeat(2_000_000) } }]
  const skip = new Set(["/api/export", "/api/upload", "/api/cv/parse"]) // reciben archivos; se prueban aparte
  for (const { route } of policy.filter((p) => p.access === "sesion" && !skip.has(p.route))) {
    for (const g of garbage) {
      const r = await call(a, "POST", concrete(route), g)
      check(`basura POST ${route} (${Object.keys(g)[0]}) no es 500`, r.status < 500, `${r.status} ${r.text.slice(0, 120)}`)
      check(`basura POST ${route} no filtra trazas`, !/at .*\.(ts|js):\d+|node_modules|ECONNREFUSED|postgres|SELECT |password/i.test(r.text), r.text.slice(0, 120))
    }
    const g = await call(a, "GET", concrete(route) + "?q=%00&id=../../etc/passwd&limit=-1&page=abc")
    check(`GET raro ${route} no es 500`, g.status < 500, `${g.status} ${g.text.slice(0, 100)}`)
  }
  // 4. Páginas sin sesión: llevan a /login (salvo las públicas).
  for (const p of ["/", "/ofertas", "/ajustes", "/cv", "/mis-ofertas", "/notificaciones", "/registros", "/historias", "/guardar?url=https://x.com"]) {
    const r = await call(null, "GET", p)
    check(`página ${p} sin sesión redirige a login`, r.status >= 300 && r.status < 400 && /login/.test(r.location ?? ""), `${r.status} ${r.location}`)
  }
  for (const p of ["/login", "/privacidad-extension"]) {
    const r = await call(null, "GET", p)
    check(`página pública ${p} responde 200`, r.status === 200, String(r.status))
  }
  // 5. Redirecciones abiertas.
  for (const p of ["/auth/callback?next=https://evil.com", "/auth/callback?next=//evil.com", "/login?next=https://evil.com", "/auth/callback?code=x&next=/\\evil.com"]) {
    const r = await call(null, "GET", p)
    check(`sin redirección abierta ${p}`, !/^(https?:)?\/\/(?!localhost)/.test(r.location ?? "") && !/evil\.com/.test(r.location ?? ""), `${r.status} ${r.location}`)
  }
} finally {
  await cleanup()
  summary("Seguridad 1")
}
