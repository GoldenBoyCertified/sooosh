// Prueba de ESTRÉS de la importación de ofertas por enlace (31-dic-2026): ráfagas, entradas hostiles y concurrencia contra /api/share (el Atajo «Guardar en Sooosh»).
//   node --env-file-if-exists=.env.local scripts/qa/stress-share.mjs [ráfaga=60]
// Qué cubre: rechazo limpio de entradas hostiles (nunca 5xx), tope de 40 peticiones por minuto por IP, latencia bajo concurrencia y que una misma oferta no se duplique. La RUTA FELIZ (guardar de verdad)
// no se puede ejercitar por HTTP sin un sitio de ofertas real: se prueba dentro del proceso con `tests/ingest-db-stress.test.ts` y `tests/ingest-stress.test.ts`.
// Usa un usuario temporal (qa-…@sooosh.invalid) y una dirección de documentación (203.0.113.x) para no tocar los límites de nadie; al terminar BORRA el usuario y todo lo suyo.
// Solo apunta al servidor local (BASE_URL, por defecto http://localhost:3000). No hace peticiones a sitios reales: los enlaces válidos usan example.com (dominio de documentación de IANA; es la única petición externa) y los hostiles, `.invalid`.
import { randomBytes, createHash, randomUUID } from "node:crypto"
import { BASE, makeUser, cleanup, sql } from "./lib.mjs"

const burst = Number(process.argv[2] ?? 60)
const ip = `203.0.113.${Math.floor(Math.random() * 200) + 1}`
const pct = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : 0)
const key = `sk_${randomBytes(32).toString("base64url")}`

async function shot(body, { auth = key, ipv = ip, raw } = {}) {
  const t0 = performance.now()
  const res = await fetch(`${BASE}/api/share`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${auth}`, "x-forwarded-for": ipv }, body: raw ?? JSON.stringify(body) })
  const text = await res.text()
  return { status: res.status, ms: performance.now() - t0, text: text.slice(0, 90) }
}
const table = (name, rs) => {
  const by = {}
  for (const r of rs) by[r.status] = (by[r.status] ?? 0) + 1
  const ms = rs.map((r) => r.ms)
  console.log(`${name.padEnd(34)} n=${String(rs.length).padStart(3)}  estados=${JSON.stringify(by)}  p50=${Math.round(pct(ms, 0.5))} ms  p95=${Math.round(pct(ms, 0.95))} ms  máx=${Math.round(Math.max(0, ...ms))} ms`)
}
const page = (n) => `Desarrollador Backend ${n}\nEmpresa Prueba S.A.S.\nBogotá, Colombia · Remoto\nRequisitos:\n- 3 años con Node.js y PostgreSQL\n- Inglés intermedio\nResponsabilidades:\n- Diseñar APIs\n- Escribir pruebas\nPostula a talento${n}@empresa-prueba.invalid`

try {
  const u = await makeUser("stress")
  await sql`insert into public.share_keys (user_id, key_hash) values (${u.id}, ${createHash("sha256").update(key).digest("hex")}) on conflict (user_id) do update set key_hash = excluded.key_hash`
  console.log(`Servidor ${BASE} · usuario ${u.id.slice(0, 8)} · IP de prueba ${ip}\n`)

  // 1. Clave inválida o ausente: nunca debe llegar a la base de ofertas.
  table("clave inválida", await Promise.all([shot({ url: "https://a.invalid/1" }, { auth: "sk_mala" }), shot({ url: "https://a.invalid/1" }, { auth: "" }), shot({ url: "https://a.invalid/1" }, { auth: `sk_${"A".repeat(43)}` })]))

  // 2. Entradas hostiles: todas deben responder 4xx limpio (nunca 500) y rápido.
  const hostile = [
    { url: "javascript:alert(1)" }, { url: "file:///etc/passwd" }, { url: "ftp://x.invalid/a" }, { url: "http://127.0.0.1:3000/api/db/health" }, { url: "http://localhost/admin" },
    { url: "http://169.254.169.254/latest/meta-data/" }, { url: "http://[::1]/" }, { url: "http://0x7f000001/" }, { url: "https://a.invalid/" + "x".repeat(6000) },
    { url: "https://a.invalid/?" + Array.from({ length: 400 }, (_, i) => `p${i}=${i}`).join("&") }, { url: "" }, { url: 123 }, { url: null }, { url: ["a"] }, {}, { texto: "sin url" },
    { url: "https://a.invalid/ñandú/%00/%ff", v: "3", page: "\u0000\u0001\u202e" + "💥".repeat(500) }, { url: "https://a.invalid/sql'; drop table jobs;--" },
  ]
  const h = []
  for (const b of hostile) h.push(await shot(b))
  h.push(await shot(null, { raw: "{no es json" }), await shot(null, { raw: "" }), await shot(null, { raw: "[]" }))
  table("entradas hostiles", h)
  const bad = h.filter((r) => r.status >= 500)
  if (bad.length) console.log("  ✗ 5xx con entrada hostil:", bad.map((r) => `${r.status} ${r.text}`))

  // 3. Texto de página enorme (el límite del servidor es 20.000 caracteres).
  table("página de 5 MB", [await shot({ url: "https://grande.invalid/1", v: "3", page: "a ".repeat(2_500_000) })])

  // 4. Importación válida concurrente: 8 ofertas distintas a la vez.
  const valid = await Promise.all(Array.from({ length: 8 }, (_, i) => shot({ url: `https://example.com/oferta/${randomUUID().slice(0, 8)}-${i}`, v: "3", page: page(i) })))
  table("8 ofertas válidas a la vez", valid)
  console.log("  muestra:", valid[0].status, valid[0].text.replace(/\s+/g, " "))

  // 5. La MISMA oferta 10 veces a la vez: debe guardarse una sola.
  const same = `https://example.com/repetida-${randomUUID().slice(0, 8)}`
  table("misma oferta ×10 a la vez", await Promise.all(Array.from({ length: 10 }, () => shot({ url: same, v: "3", page: page(99) }))))
  const [{ n: dupes }] = await sql`select count(*)::int n from public.tracked_offers where user_id = ${u.id} and source_url like ${same + "%"}`
  console.log(`  filas guardadas de esa oferta: ${dupes} ${dupes <= 1 ? "✓ (nunca más de una)" : "✗ (debería ser 1 como máximo)"}`)

  // 6. Ráfaga hasta el límite: el tope por IP es de 40 por minuto; lo que pase debe ser 429, no error.
  const ip2 = `203.0.113.${Math.floor(Math.random() * 200) + 1}`
  table(`ráfaga de ${burst} desde una IP`, await Promise.all(Array.from({ length: burst }, (_, i) => shot({ url: `https://example.com/rafaga-${randomUUID().slice(0, 8)}-${i}`, v: "3", page: page(1000 + i) }, { ipv: ip2 }))))

  const [{ n }] = await sql`select count(*)::int n from public.tracked_offers where user_id = ${u.id}`
  console.log(`\nOfertas guardadas por la prueba: ${n} (se borran al terminar)`)
} finally {
  await cleanup()
  await sql`delete from public.rate_limits where key like 'ip:203.0.113.%'`.catch(() => {})
  await sql.end()
}
