import { createPublicKey, verify } from "node:crypto"

/** Prefijo DER de una clave pública Ed25519 (SPKI): Discord entrega la clave como 32 bytes en hexadecimal. */
const SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex")
/** Discord rechaza el servidor si acepta firmas viejas: no se admite una marca de tiempo con más de 5 minutos. */
export const MAX_SKEW_SECONDS = 300

/** Comprueba que la petición viene de Discord (firma Ed25519 sobre `marca de tiempo + cuerpo`). Cualquier fallo es «no». */
export function verifyDiscord(publicKeyHex: string | undefined, signatureHex: string | null, timestamp: string | null, rawBody: string, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  try {
    if (!publicKeyHex || !signatureHex || !timestamp || !/^[0-9a-f]{64}$/i.test(publicKeyHex) || !/^[0-9a-f]{128}$/i.test(signatureHex) || !/^\d{9,12}$/.test(timestamp)) return false
    if (Math.abs(nowSeconds - Number(timestamp)) > MAX_SKEW_SECONDS) return false
    const key = createPublicKey({ key: Buffer.concat([SPKI_PREFIX, Buffer.from(publicKeyHex, "hex")]), format: "der", type: "spki" })
    return verify(null, Buffer.from(timestamp + rawBody), key, Buffer.from(signatureHex, "hex"))
  } catch {
    return false
  }
}
