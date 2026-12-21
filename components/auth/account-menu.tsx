"use client"

import { useState } from "react"
import Link from "next/link"
import { useEffect } from "react"
import { BookmarkIcon, ChevronsUpDownIcon, UserRoundPenIcon, LogOutIcon, SettingsIcon, ShieldCheckIcon } from "lucide-react"
import { whoAmI } from "@/app/cuenta/actions"
import { initialsOf as initials } from "@/lib/auth/last-user"
import { clearLocalAccountData } from "@/lib/auth/local-data"
import { NAV_POPOVER_OFFSET } from "@/lib/nav"
import { useAccountName } from "@/components/auth/account-context"
import { PrivacyDialog } from "@/components/privacy/privacy-dialog"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"


/** Menú de la cuenta (en todas las cabeceras): quién eres, Ajustes y «Cerrar sesión» en este dispositivo. */
export function AccountMenu({ wide = false }: { /** selector de cuenta de la barra lateral: nombre y correo con una flecha, en vez del botón de iniciales */ wide?: boolean }) {
  const [me, setMe] = useState<{ name: string; email: string } | null>(null)
  const [leaving, setLeaving] = useState(false)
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

  return (
    <>
    <DropdownMenu onOpenChange={(open) => open && void whoAmI().then(setMe).catch(() => {})}>
      {wide ? (
        <DropdownMenuTrigger render={<Button variant="secondary" aria-label="Mi cuenta" className="h-11 w-full justify-start gap-2 rounded-xl px-2" />}>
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
        <DropdownMenuItem render={<Link href="/cv" />}>
          <UserRoundPenIcon aria-hidden />
          Your resume
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/mis-ofertas" />}>
          <BookmarkIcon aria-hidden />
          Mis ofertas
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
      </DropdownMenuContent>
    </DropdownMenu>
    <PrivacyDialog open={privacyOpen} onOpenChange={setPrivacyOpen} />
    </>
  )
}
