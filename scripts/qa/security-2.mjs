// QA de seguridad, parte 2: aislamiento entre cuentas, claves, SSRF, límites de peticiones y secretos. node --env-file=.env.local scripts/qa/security-2.mjs
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { makeUser, call, check, note, cleanup, summary, sql } from "./lib.mjs"

const M = `QA-MARCA-${Math.random().toString(36).slice(2, 10)}`
try {
  const a = await makeUser("a")
  const b = await makeUser("b")

  // ── Datos de A, con una marca que no debe aparecer jamás para B ──
  const [col] = await sql`insert into public.collections (user_id, name) values (${a.id}, ${M + " categoría"}) returning id`
  const [off] = await sql`insert into public.tracked_offers (user_id, source_url, original_url, title, company, offer, text, collection_id, note) values (${a.id}, ${"https://example.com/" + M}, ${"https://example.com/" + M}, ${M + " oferta"}, ${M + " empresa"}, '{}'::jsonb, ${M + " texto"}, ${col.id}, ${M + " nota"}) returning id`
  const [al] = await sql`insert into public.alerts (user_id, name, filters) values (${a.id}, ${M + " alerta"}, '{}'::jsonb) returning id`
  await sql`insert into public.notifications (user_id, kind, title, href) values (${a.id}, 'empresa_nueva', ${M + " aviso"}, '/ofertas')`
  await sql`update public.profiles set resume = ${sql.json({ name: M + " resume" })}, stories = ${sql.json([{ id: "1", title: M + " historia" }])} where id = ${a.id}`
  await sql`insert into public.cvs (user_id, cv, validated_at) values (${a.id}, ${sql.json({ name: M + " cv" })}, now())`

  // 1. B no ve nada de A en ninguna lectura.
  for (const p of ["/api/saved", "/api/avisos", "/api/collections", "/api/resume", "/api/cv/profile", "/api/stories", "/api/export", "/api/push", "/api/share-key", "/api/api-key", "/api/design", "/api/extension", "/api/consent", "/api/changes", "/api/learning", "/api/registros"]) {
    const r = await call(b, "GET", p)
    check(`B no ve datos de A en ${p}`, !r.text.includes(M), `${r.status}`)
    check(`${p} (B) no es 500`, r.status < 500, `${r.status} ${r.text.slice(0, 100)}`)
  }
  // 2. Páginas con id de A, vistas por B.
  for (const p of [`/mis-ofertas/${off.id}`, `/alertas/${al.id}`, `/api/oferta/${off.id}`, `/api/jobs/${off.id}/fit`]) {
    const r = await call(b, "GET", p)
    check(`B no abre ${p}`, !r.text.includes(M), `${r.status}`)
    const rA = await call(a, "GET", p)
    note(`A sí abre ${p}: ${rA.status}`)
  }
  // 3. B intenta escribir sobre lo de A (rutas con cuerpo).
  for (const [m, p, body] of [["POST", "/api/collections", { id: col.id, name: "hackeada" }], ["DELETE", "/api/collections", { id: col.id }], ["POST", "/api/saved", { id: off.id }], ["DELETE", "/api/saved", { id: off.id }], ["POST", "/api/avisos", { id: al.id, read: true }], ["DELETE", "/api/avisos", { id: al.id }]]) {
    await call(b, m, p, { body })
  }
  const [still] = await sql`select (select name from public.collections where id = ${col.id}) as c, (select count(*)::int from public.tracked_offers where id = ${off.id}) as o, (select count(*)::int from public.alerts where id = ${al.id}) as al`
  check("B no pudo renombrar ni borrar lo de A", still.c === M + " categoría" && still.o === 1 && still.al === 1, JSON.stringify(still))

  // 4. Claves personales.
  const sk = (await call(a, "POST", "/api/share-key")).json?.key
  const sa = (await call(a, "POST", "/api/api-key")).json?.key
  check("se crearon las claves de A", !!sk && !!sa)
  const mcp = (key, extra = {}) => call(null, "POST", "/api/mcp", { body: { jsonrpc: "2.0", id: 1, method: "tools/list" }, headers: { authorization: `Bearer ${key}`, ...extra } })
  check("MCP acepta su clave sa_", (await mcp(sa)).status === 200)
  check("MCP rechaza la clave sk_ del Atajo", (await mcp(sk)).status === 401)
  check("MCP rechaza una clave inventada", (await mcp("sa_" + "A".repeat(43))).status === 401)
  check("MCP rechaza la clave con basura al final", (await mcp(sa + "x")).status === 401)
  check("MCP rechaza la clave en la dirección (query)", (await call(null, "POST", `/api/mcp?key=${sa}`, { body: { jsonrpc: "2.0", id: 1, method: "tools/list" } })).status === 401)
  const share = (key, url = "https://example.com/qa-" + M) => call(null, "POST", "/api/share", { body: { url }, headers: { authorization: `Bearer ${key}` } })
  check("el Atajo rechaza la clave sa_ del asistente", (await share(sa)).status === 401)
  check("el Atajo rechaza una clave inventada", (await share("sk_" + "A".repeat(43))).status === 401)
  // La clave sa_ no abre rutas de sesión.
  check("clave sa_ no vale como sesión", (await call(null, "GET", "/api/saved", { headers: { authorization: `Bearer ${sa}` } })).status === 401)
  // Revocar corta el acceso al instante.
  await call(a, "DELETE", "/api/api-key")
  check("clave sa_ anulada deja de valer", (await mcp(sa)).status === 401)
  await call(a, "POST", "/api/share-key") // crea otra: la vieja deja de valer
  check("clave sk_ reemplazada deja de valer", (await share(sk)).status === 401)

  // 5. SSRF: enlaces hacia la red interna no se leen ni se devuelven.
  const targets = ["http://127.0.0.1:3000/api/db/health", "http://localhost:3000/login", "http://[::1]:3000/login", "http://0.0.0.0:3000/login", "http://2130706433:3000/login", "http://0x7f000001:3000/login", "http://127.1:3000/login", "http://169.254.169.254/latest/meta-data/", "http://metadata.google.internal/computeMetadata/v1/", "http://10.0.0.1/", "http://192.168.1.1/", "http://172.16.0.1/", "http://user:pass@127.0.0.1:3000/login", "file:///etc/passwd", "ftp://127.0.0.1/", "gopher://127.0.0.1:6379/", "javascript:alert(1)", "http://localtest.me:3000/login", "http://127.0.0.1.nip.io:3000/login"]
  for (const route of ["/api/link", "/api/companies", "/api/offer"]) {
    for (const t of targets) {
      const r = await call(a, "POST", route, { body: { url: t } })
      const leaked = /"status"\s*:\s*"ok"|<title>|Iniciar sesión|root:x:0|ami-id|instance-id/i.test(r.text) && !/No pudimos|no válid|No se pudo|no es v/i.test(r.text)
      check(`SSRF ${route} ${t}`, r.status < 500 && !leaked && r.status !== 200, `${r.status} ${r.text.slice(0, 120)}`)
    }
  }
  // 6. Límites de peticiones con clave mala o sin firma.
  for (const [name, fn] of [["/api/mcp clave falsa", () => mcp("sa_" + "B".repeat(43))], ["/api/share clave falsa", () => share("sk_" + "B".repeat(43))], ["/api/discord sin firma", () => call(null, "POST", "/api/discord", { body: { type: 1 } })]]) {
    let limited = false
    for (let i = 0; i < 330 && !limited; i++) limited = (await fn()).status === 429
    check(`límite de peticiones en ${name}`, limited)
  }

  // 7. Secretos: ni en el repositorio, ni en su historia, ni en lo que baja al navegador.
  const env = readFileSync(".env.local", "utf8").split("\n").map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/)).filter(Boolean)
  const secrets = env.filter(([, k, v]) => /SECRET|KEY|TOKEN|PASSWORD|DATABASE_URL/.test(k) && !k.startsWith("NEXT_PUBLIC") && v.replace(/["']/g, "").length >= 12)
  for (const [, k, raw] of secrets) {
    const v = raw.replace(/^["']|["']$/g, "")
    const inRepo = spawnSync("git", ["grep", "-q", "-F", "-e", v, "--", ".", ":(exclude).env.local"]).status === 0
    check(`secreto ${k} no está en el repositorio`, !inRepo)
    const hist = spawnSync("git", ["log", "--all", "-S", v, "--oneline"], { encoding: "utf8" })
    check(`secreto ${k} no está en la historia de git`, !hist.stdout.trim(), hist.stdout.trim().slice(0, 80))
    const bundle = spawnSync("grep", ["-rqF", "-e", v, ".next/static"]).status === 0
    check(`secreto ${k} no está en el paquete del navegador`, !bundle)
  }
  note(`secretos revisados: ${secrets.map(([, k]) => k).join(", ")}`)
} finally {
  await cleanup()
  summary("Seguridad 2")
}
