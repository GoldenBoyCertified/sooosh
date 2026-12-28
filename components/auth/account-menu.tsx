"use client"

import { useState } from "react"
import Link from "next/link"
import { useEffect } from "react"
import { BookmarkIcon, ChevronsUpDownIcon, PlusIcon, UsersIcon, UserRoundPenIcon, LogOutIcon, SearchIcon, SettingsIcon, ShieldCheckIcon } from "@/components/icons"
import { toast } from "sonner"
import { linkedAccounts, whoAmI } from "@/app/cuenta/actions"
import { MAX_ACCOUNTS, type AccountView } from "@/lib/auth/accounts"
import { initialsOf as initials } from "@/lib/auth/last-user"
import { clearLocalAccountData } from "@/lib/auth/local-data"
import { NAV_POPOVER_OFFSET } from "@/lib/nav"
import { useAccountName } from "@/components/auth/account-context"
import { PrivacyDialog } from "@/components/privacy/privacy-dialog"
import { Button } from "@/components/ui/button"
import { PALETTE_EVENT } from "@/lib/palette/commands"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"


/** Menú de la cuenta (en todas las cabeceras): quién eres, Ajustes y «Cerrar sesión» en este dispositivo. */
export function AccountMenu({ wide = false }: { /** selector de cuenta de la barra lateral: nombre y correo con una flecha, en vez del botón de iniciales */ wide?: boolean }) {
  const [me, setMe] = useState<{ name: string; email: string } | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [accounts, setAccounts] = useState<AccountView[]>([])
  const [privacyOpen, setPrivacyOpen] = useState(false)
  // Las iniciales vienen del servidor (siempre visibles); el correo se pide al abrir el menú.
  const name = useAccountName() ?? me?.name ?? ""
  // El selector de la barra lateral muestra el correo desde el principio.
  useEffect(() => {
    if (wide) void whoAmI().then(setMe).catch(() => {})
  }, [wide])

  async function logout() {
    setLeaving(true)
    await fetch("/auth/salir", { method: "POST" }).catch(() => {})
    clearLocalAccountData({ silent: true })
    window.location.assign("/login") // recarga completa a propósito: no debe quedar estado de la sesión anterior
  }

  /** Varias cuentas (docs/PLAN-VARIAS-CUENTAS.md): las rutas responden JSON y, si salió bien, la página se recarga entera para no mezclar datos de dos personas. */
  async function post(path: string, body?: unknown): Promise<{ ok: boolean; data: { url?: string; error?: string; expired?: boolean } }> {
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) }).catch(() => null)
    if (!res) return { ok: false, data: { error: "No hay conexión. Inténtalo de nuevo." } }
    return { ok: res.ok, data: await res.json().catch(() => ({})) }
  }
  async function switchTo(id: string) {
    const r = await post("/auth/cambiar", { id })
    if (r.ok) {
      clearLocalAccountData({ silent: true })
      return window.location.assign("/")
    }
    toast.error(r.data.error ?? "No se pudo cambiar de cuenta.")
    if (r.data.expired) void linkedAccounts().then(setAccounts)
  }
  async function addAccount() {
    const r = await post("/auth/vincular")
    if (r.ok && r.data.url) return window.location.assign(r.data.url)
    toast.error(r.data.error ?? "No se pudo agregar la cuenta.")
  }
  async function logoutAll() {
    setLeaving(true)
    await fetch("/auth/salir?todas=1", { method: "POST" }).catch(() => {})
    clearLocalAccountData({ silent: true })
    window.location.assign("/login")
  }
  const others = accounts.filter((a) => !a.active)

  return (
    <>
    <DropdownMenu onOpenChange={(open) => {
      if (!open) return
      void whoAmI().then(setMe).catch(() => {})
      void linkedAccounts().then(setAccounts).catch(() => {})
    }}>
      {wide ? (
        <DropdownMenuTrigger render={<Button variant="secondary" aria-label="Mi cuenta" className="h-11 w-full justify-start gap-2 rounded-lg px-2" />}>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-background text-xs font-medium">{initials(name)}</span>
          <span className="flex min-w-0 flex-1 flex-col items-start gap-0 text-left leading-tight">
            <span className="w-full truncate text-sm font-medium">{name || "Mi cuenta"}</span>
            {me?.email && <span className="w-full truncate text-xs font-normal text-muted-foreground">{me.email}</span>}
          </span>
          <ChevronsUpDownIcon className="shrink-0 text-muted-foreground" aria-hidden />
        </DropdownMenuTrigger>
      ) : (
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Mi cuenta" className="bg-muted text-xs font-medium dark:bg-muted/50" />}>
          {initials(name)}
        </DropdownMenuTrigger>
      )}
      <DropdownMenuContent side={wide ? "top" : "bottom"} align={wide ? "start" : "end"} sideOffset={wide ? 8 : NAV_POPOVER_OFFSET} className={wide ? "w-(--anchor-width) min-w-56" : "w-67"}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5">
            <span className="truncate text-base font-medium text-foreground">{name || "Mi cuenta"}</span>
            {me?.email && <span className="truncate text-sm font-normal text-muted-foreground">{me.email}</span>}
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          {others.map((a) => (
            <DropdownMenuItem key={a.id} onClick={() => void switchTo(a.id)}>
              <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-medium">{initials(a.name || a.email)}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-0 leading-tight">
                <span className="truncate text-sm">{a.name || a.email}</span>
                <span className="truncate text-xs text-muted-foreground">{a.email}</span>
              </span>
            </DropdownMenuItem>
          ))}
          {accounts.length < MAX_ACCOUNTS && (
            <DropdownMenuItem onClick={() => void addAccount()}>
              <PlusIcon aria-hidden />
              Agregar otra cuenta
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => window.dispatchEvent(new Event(PALETTE_EVENT))}>
          <SearchIcon aria-hidden />
          Buscar en Sooosh
          <DropdownMenuShortcut>⌘K</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/cv" />}>
          <UserRoundPenIcon aria-hidden />
          Your resume
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/ofertas?tab=guardados" />}>
          <BookmarkIcon aria-hidden />
          Guardados
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/ajustes" />}>
          <SettingsIcon aria-hidden />
          Ajustes
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setPrivacyOpen(true)}>
          <ShieldCheckIcon aria-hidden />
          Privacidad
        </DropdownMenuItem>
        <DropdownMenuItem disabled={leaving} onClick={() => void logout()}>
          <LogOutIcon aria-hidden />
          Cerrar sesión
        </DropdownMenuItem>
        {others.length > 0 && (
          <DropdownMenuItem disabled={leaving} onClick={() => void logoutAll()}>
            <UsersIcon aria-hidden />
            Cerrar todas las sesiones
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
    <PrivacyDialog open={privacyOpen} onOpenChange={setPrivacyOpen} />
    </>
  )
}
