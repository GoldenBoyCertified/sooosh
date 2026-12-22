// Utilidades de las pruebas de QA: usuarios de prueba temporales (se borran SIEMPRE), peticiones con su sesión y un contador de resultados.
// Los usuarios son `qa-…@sooosh.invalid`, solo existen mientras corre el script y sus datos cuelgan de auth.users con cascade.
import { createClient } from "@supabase/supabase-js"
import { createServerClient } from "@supabase/ssr"
import { createHmac, randomUUID } from "node:crypto"
import postgres from "postgres"

export const BASE = process.env.BASE_URL ?? "http://localhost:3000"
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
export const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } })
export const sql = postgres(process.env.DATABASE_URL, { max: 2, prepare: false })
const created = []

export async function makeUser(label, { adminRole = false } = {}) {
  const email = `qa-${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@sooosh.invalid`
  const { data: made, error } = await admin.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: `QA ${label}` } })
  if (error) throw error
  const id = made.user.id
  created.push(id)
  const deviceId = randomUUID()
  const expiresAt = Date.now() + 3_600_000
  await sql`insert into public.profiles (id, name, country, city, role_interests, alerts_seeded) values (${id}, ${`QA ${label}`}, 'CO', 'Bogotá', ${["Diseñador UX/UI"]}, true)`
  await sql`insert into public.trusted_devices (id, user_id, remember, label, expires_at) values (${deviceId}, ${id}, false, 'QA', ${new Date(expiresAt).toISOString()})`
  const body = `${deviceId}.${id}.${expiresAt}.0`
  const device = `${body}.${createHmac("sha256", process.env.AUTH_DEVICE_SECRET).update(body).digest("hex")}`
  const { data: link, error: e2 } = await admin.auth.admin.generateLink({ type: "magiclink", email })
  if (e2) throw e2
  const jar = new Map()
  const ssr = createServerClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (l) => l.forEach((c) => jar.set(c.name, c.value)) } })
  const { error: e3 } = await ssr.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token })
  if (e3) throw e3
  const cookie = [`ct_device=${device}`, ...[...jar].map(([n, v]) => `${n}=${v}`)].join("; ")
  return { id, email, cookie, adminRole }
}

/** Petición con la sesión de `who` (o sin ella). Nunca sigue redirecciones para poder verlas. */
export async function call(who, method, path, { body, headers = {}, raw } = {}) {
  const h = { ...(who ? { cookie: who.cookie } : {}), ...headers }
  let payload
  if (raw !== undefined) payload = raw
  else if (body !== undefined) {
    payload = JSON.stringify(body)
    h["content-type"] ??= "application/json"
  }
  const res = await fetch(BASE + path, { method, headers: h, body: payload, redirect: "manual" })
  const text = await res.text()
  let json = null
  try { json = JSON.parse(text) } catch {}
  return { status: res.status, text, json, location: res.headers.get("location"), headers: res.headers }
}

export const results = { pass: 0, fail: [], note: [] }
export function check(name, ok, detail = "") {
  if (ok) results.pass++
  else {
    results.fail.push(`${name}${detail ? " → " + detail : ""}`)
    console.log("✗", name, detail)
  }
}
export const note = (s) => results.note.push(s)

export async function cleanup() {
  for (const id of created) {
    const { error } = await admin.auth.admin.deleteUser(id)
    if (error) console.log("NO SE PUDO BORRAR EL USUARIO", id, error.message)
  }
  await sql.end({ timeout: 2 }).catch(() => {})
  console.log(`usuarios de prueba borrados: ${created.length}`)
}

export function summary(title) {
  console.log(`\n${title}: ${results.pass} bien, ${results.fail.length} fallos`)
  for (const f of results.fail) console.log("  ✗", f)
  for (const n of results.note) console.log("  ·", n)
  process.exitCode = results.fail.length ? 1 : 0
}
