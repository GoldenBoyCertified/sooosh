/**
 * Varias cuentas en un mismo dispositivo (plan en docs/PLAN-VARIAS-CUENTAS.md, decidido con Juan el 21-dic-2026).
 * La cookie `ct_accounts` guarda, de cada cuenta vinculada, lo mínimo para volver a ella: su cookie de dispositivo (firmada) y el token de renovación de Supabase.
 * Va CIFRADA (AES-GCM, clave derivada de AUTH_DEVICE_SECRET) y es `httpOnly`: ni la página ni una extensión la leen. Sin la cookie de dispositivo firmada y vigente
 * (y no revocada en la base) el token no abre nada. Usa Web Crypto, como `device.ts`.
 */
export const ACCOUNTS_COOKIE = "ct_accounts"
export const MAX_ACCOUNTS = 4
export const ACCOUNTS_MAX_AGE = 30 * 86_400

export type LinkedAccount = { id: string; name: string; email: string; device: string; refresh: string }
/** Lo que se muestra en el menú: nada secreto. */
export type AccountView = { id: string; name: string; email: string; active: boolean }

const enc = new TextEncoder()
const dec = new TextDecoder()

function secret(): string {
  const s = process.env.AUTH_DEVICE_SECRET
  if (!s || s.length < 32) throw new Error("Falta AUTH_DEVICE_SECRET (32+ caracteres) en .env.local.")
  return s
}

async function key(): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(`accounts:${secret()}`))
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"])
}

const b64 = (b: Uint8Array) => Buffer.from(b).toString("base64url")
const unb64 = (s: string) => new Uint8Array(Buffer.from(s, "base64url"))

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : "")

/** Se queda solo con lo esperado y recorta los largos: lo que sale de la cookie nunca se usa tal cual. */
function clean(list: unknown): LinkedAccount[] {
  if (!Array.isArray(list)) return []
  const out: LinkedAccount[] = []
  for (const a of list) {
    const x = a as Record<string, unknown>
    const acc = { id: clip(x?.id, 64), name: clip(x?.name, 80), email: clip(x?.email, 120), device: clip(x?.device, 400), refresh: clip(x?.refresh, 200) }
    if (acc.id && acc.email && acc.device && acc.refresh && !out.some((o) => o.id === acc.id)) out.push(acc)
  }
  return out.slice(0, MAX_ACCOUNTS)
}

export async function sealAccounts(list: LinkedAccount[]): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const body = enc.encode(JSON.stringify(clean(list)))
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(), body))
  return `${b64(iv)}.${b64(cipher)}`
}

/** Descifra con desconfianza: si la cookie fue manipulada, está corrupta o es de otra clave, devuelve lista vacía. */
export async function openAccounts(value: string | undefined): Promise<LinkedAccount[]> {
  if (!value) return []
  try {
    const [iv, cipher] = value.split(".")
    if (!iv || !cipher) return []
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) as BufferSource }, await key(), unb64(cipher) as BufferSource)
    return clean(JSON.parse(dec.decode(plain)))
  } catch {
    return []
  }
}

/** Agrega o reemplaza la cuenta (la más reciente va primero). Pasado el máximo, se descarta la más antigua que no esté activa. */
export function upsertAccount(list: LinkedAccount[], acc: LinkedAccount, activeId?: string): LinkedAccount[] {
  const next = [acc, ...list.filter((a) => a.id !== acc.id)]
  while (next.length > MAX_ACCOUNTS) {
    const i = [...next].map((a) => a.id).reverse().findIndex((id) => id !== (activeId ?? acc.id))
    next.splice(next.length - 1 - i, 1)
  }
  return next
}

export const removeAccount = (list: LinkedAccount[], id: string): LinkedAccount[] => list.filter((a) => a.id !== id)

export function accountViews(list: LinkedAccount[], activeId: string): AccountView[] {
  return list.map((a) => ({ id: a.id, name: a.name, email: a.email, active: a.id === activeId }))
}

/** Solo peticiones del propio sitio: el navegador manda `Origin` en todo POST; sin él o con otro valor, se rechaza (contra CSRF). */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin")
  return !!origin && origin === new URL(request.url).origin
}
