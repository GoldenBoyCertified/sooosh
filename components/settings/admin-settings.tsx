"use client"

import { DiscardsAdmin } from "@/components/jobs/discards-admin"
import { JobsAdmin } from "@/components/jobs/jobs-admin"
import { RoleRulesAdmin } from "@/components/jobs/role-rules-admin"
import { SourcesAdmin } from "@/components/jobs/sources-admin"

/**
 * Paneles de administración dentro de Ajustes. Solo se arman si el servidor confirma que la cuenta es de administrador (`ADMIN_EMAILS`); las rutas
 * vuelven a comprobarlo en cada llamada, así que esto es solo comodidad: sin sesión de administrador las respuestas son 401.
 */
async function api(path: string, init: RequestInit = {}) {
  const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init.headers } })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "No se pudo completar la acción.")
  return data as Record<string, unknown>
}

export const AdminSourcesPanel = () => <SourcesAdmin api={api} bare />
export const AdminDiscardsPanel = () => <DiscardsAdmin api={api} />
export const AdminRulesPanel = () => <RoleRulesAdmin api={api} bare />

/** «Cargar y revisar ofertas»: el panel de ofertas dentro de una hoja de Ajustes (antes era la página /admin/ofertas). */
export function AdminOffersPanel() {
  return <JobsAdmin bare />
}
