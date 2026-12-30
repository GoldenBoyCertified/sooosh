"use client"

import Link from "next/link"
import { useCallback } from "react"
import { buttonVariants } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { RoleRulesAdmin } from "@/components/jobs/role-rules-admin"
import { SourcesAdmin } from "@/components/jobs/sources-admin"

/**
 * Administración dentro de Ajustes. Solo se dibuja si el servidor confirma que la cuenta es de administrador (`ADMIN_EMAILS`); las rutas
 * vuelven a comprobarlo en cada llamada, así que esto es solo comodidad: sin sesión de administrador las respuestas son 401.
 */
export function AdminSettings() {
  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", ...init.headers } })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error((data as { error?: string }).error ?? "No se pudo completar la acción.")
    return data as Record<string, unknown>
  }, [])

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <SourcesAdmin api={api} />
      <Separator />
      <RoleRulesAdmin api={api} />
      <Separator />
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Cargar y revisar ofertas</p>
        <p className="text-xs text-muted-foreground">Pega un enlace o un texto, corrige y administra las ofertas guardadas.</p>
        <Link href="/admin/ofertas" className={buttonVariants({ variant: "secondary", className: "self-start" })}>
          <span className="truncate">Abrir el panel de ofertas</span>
        </Link>
      </div>
    </div>
  )
}
