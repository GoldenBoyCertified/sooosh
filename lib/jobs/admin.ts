import { createHash, timingSafeEqual } from "node:crypto"
import { NextResponse } from "next/server"
import { getSession } from "@/lib/auth/session"
import { isAdminEmail } from "@/lib/auth/admin-emails"

/**
 * Acceso de administración (solo Juan carga ofertas mientras no existan cuentas): una clave en `.env.local` (ADMIN_TOKEN) que el panel
 * envía en la cabecera `x-admin-token`. Devuelve una respuesta de error si no pasa, o null si pasa. Comparación en tiempo constante.
 */
const sha = (s: string) => createHash("sha256").update(s).digest()

export function requireAdmin(request: Request): NextResponse | null {
  const expected = process.env.ADMIN_TOKEN
  if (!expected || expected.length < 12) {
    return NextResponse.json({ error: "El panel de ofertas no está configurado: falta ADMIN_TOKEN en .env.local (mínimo 12 caracteres)." }, { status: 503 })
  }
  const given = request.headers.get("x-admin-token") ?? ""
  if (!given || !timingSafeEqual(sha(given), sha(expected))) {
    return NextResponse.json({ error: "Clave de administrador incorrecta." }, { status: 401 })
  }
  return null
}

/**
 * Acceso de administración, la forma cómoda: una sesión válida de Google cuyo correo está en `ADMIN_EMAILS` (variable de entorno, separada por comas)
 * entra sin clave. Si no, se cae a la clave `x-admin-token` de siempre. La sesión es la verificada del servidor (cookie de dispositivo firmada,
 * sesión de Supabase y dispositivo no revocado), nunca un dato que mande el navegador.
 */
export async function requireAdminAccess(request: Request): Promise<NextResponse | null> {
  const session = await getSession().catch(() => null)
  if (session && isAdminEmail(session.user.email)) return null
  return requireAdmin(request)
}
