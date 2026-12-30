/** Correos con acceso de administrador (`ADMIN_EMAILS`, separados por comas, solo en el entorno; jamás en el repositorio, que es público). */
export function adminEmails(env: string | undefined = process.env.ADMIN_EMAILS): string[] {
  return (env ?? "").split(",").map((e) => e.trim().toLowerCase()).filter((e) => e.includes("@"))
}

export function isAdminEmail(email: string | null | undefined, env?: string): boolean {
  const e = (email ?? "").trim().toLowerCase()
  return !!e && adminEmails(env).includes(e)
}
