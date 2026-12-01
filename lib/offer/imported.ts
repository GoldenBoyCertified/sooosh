import { BOOKMARKLET_VERSION, IMPORT_MAX_CHARS, IMPORT_MIN_CHARS } from "./bookmarklet"

/** Oferta que llegó desde el marcador (ver `bookmarklet.ts`), ya validada. */
export type ImportedOffer = { text: string; /** de dónde se leyó: «indeed», «selección», «datos de la oferta»… */ source: string; /** enlace de la oferta, si es http(s) */ url?: string; /** cómo se eligió el bloque (solo para diagnosticar cuando la lectura sale mal) */ diag?: string; /** empresa y lugar leídos de la cabecera de la página con las reglas del sitio (no del texto) */ company?: string; where?: string; /** destino del botón «Postularse» de la página (solo https de indeed.com) */ apply?: string; /** versión del marcador que la envió (los favoritos viejos no la traen) */ v?: number }

const MAX_ENCODED = 60_000

/**
 * Lee el fragmento `#oferta=<base64url>&fuente=…&url=…` y lo valida: el texto debe ser UTF-8 válido y tener entre 200 y 20 000 caracteres, y el enlace solo se acepta si es http(s).
 * Cualquier página puede abrir la app con un fragmento armado a mano: por eso solo sirve para PRECARGAR el texto (la persona lo revisa y decide si analizarlo).
 */
export function decodeImportHash(hash: string): ImportedOffer | null {
  const params = new URLSearchParams(hash.replace(/^#/, ""))
  const raw = params.get("oferta")
  if (!raw || raw.length > MAX_ENCODED || !/^[A-Za-z0-9_-]+$/.test(raw)) return null
  let text: string
  try {
    const b64 = raw.replace(/-/g, "+").replace(/_/g, "/")
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4))
    text = new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
  } catch {
    return null
  }
  text = text.trim()
  if (text.length < IMPORT_MIN_CHARS || text.length > IMPORT_MAX_CHARS) return null
  const source = (params.get("fuente") ?? "").replace(/[^\p{L}\p{N} ._-]/gu, "").slice(0, 40) || "tu navegador"
  let url: string | undefined
  try {
    const u = new URL(params.get("url") ?? "")
    if ((u.protocol === "http:" || u.protocol === "https:") && u.toString().length <= 500) url = u.toString()
  } catch {
    /* sin enlace válido */
  }
  const diag = (params.get("diag") ?? "").replace(/[^\p{L}\p{N} #._:/()-]/gu, "").slice(0, 160) || undefined
  const field = (k: string) => (params.get(k) ?? "").replace(/[^\p{L}\p{N} .,&'()/-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 100) || undefined
  const v = Number(params.get("v"))
  return { text, source, url, diag, company: field("empresa"), where: field("lugar"), apply: applyUrl(params.get("postular")), v: Number.isInteger(v) && v > 0 ? v : undefined }
}

/**
 * El destino del botón «Postularse» que mandó el favorito. Cualquier página puede armar el fragmento a mano, así que solo se acepta un https de una lista cerrada de dominios (hoy `indeed.com`): un
 * enlace de otro sitio se descarta y el botón usa el de la oferta. Nunca se guarda en la cuenta: puede llevar datos de la sesión de la persona y caduca.
 */
const APPLY_HOSTS = ["indeed.com"]
export function applyUrl(raw: string | null): string | undefined {
  try {
    const u = new URL(raw ?? "")
    const ok = u.protocol === "https:" && APPLY_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) && u.href.length <= 1800
    return ok ? u.href : undefined
  } catch {
    return undefined
  }
}

/** Si la dirección trae una oferta, limpia el fragmento (para que no quede en el historial ni al recargar) y devuelve lo recibido (ya validado). */
export function captureImportedFromLocation(): ImportedOffer | null {
  const o = decodeImportHash(window.location.hash)
  if (!window.location.hash.includes("oferta=")) return null
  window.history.replaceState(null, "", window.location.pathname + window.location.search)
  return o
}

/**
 * Lo que se le dice a la persona al recibir la oferta: qué detectó (la primera línea suele ser el cargo) y, si no pudo aislar la oferta de la página, qué hacer.
 * La «nota técnica» (cómo se eligió el bloque) solo se agrega cuando algo salió mal, para poder diagnosticarlo.
 */
export function importNote(o: ImportedOffer): string {
  const title = o.text.split("\n").map((l) => l.trim()).find((l) => l.length > 3)?.slice(0, 90)
  const head = `Traída desde ${o.source}${title ? `: «${title}»` : ""}.`
  // El favorito guarda el código del momento en que se instaló: si es de una versión anterior, la lectura es la vieja (más ruido) aunque la app ya esté actualizada.
  const old = o.v !== BOOKMARKLET_VERSION ? " Tu favorito es de una versión anterior: bórralo y arrastra de nuevo el botón desde «¿La oferta está en Indeed…?» para leer mejor." : ""
  if (o.source === "la página") return `${head} No pude aislar la oferta del resto de la página: selecciona su texto en Indeed y vuelve a pulsar el favorito, o edita este texto.${o.diag ? ` (${o.diag})` : ""}${old}`
  return `${head} Revisa que sea la oferta correcta y pulsa «Analizar oferta».${old}`
}
