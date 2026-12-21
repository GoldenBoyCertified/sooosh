"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { BellIcon, BellRingIcon, BookmarkIcon, BriefcaseBusinessIcon, Building2Icon, CheckIcon, FolderIcon, ArrowUpIcon, SettingsIcon, UserRoundPenIcon } from "lucide-react"
import { getBell } from "@/app/notificaciones/actions"
import { AccountMenu } from "@/components/auth/account-menu"
import { useAccountName } from "@/components/auth/account-context"
import { Logo } from "@/components/brand/logo"
import { AddLink } from "@/components/jobs/link-box"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar"

export type SidebarTab = "ofertas" | "guardados" | "fuentes"

const VIEWS: { id: SidebarTab; label: string; icon: typeof BriefcaseBusinessIcon }[] = [
  { id: "ofertas", label: "Ofertas", icon: BriefcaseBusinessIcon },
  { id: "guardados", label: "Guardados", icon: BookmarkIcon },
  { id: "fuentes", label: "Fuentes", icon: Building2Icon },
]

const LINKS = [
  { href: "/mis-ofertas", label: "Mis ofertas", icon: FolderIcon },
  { href: "/alertas", label: "Alertas", icon: BellRingIcon },
  { href: "/cv", label: "Your resume", icon: UserRoundPenIcon },
  { href: "/ajustes", label: "Ajustes", icon: SettingsIcon },
] as const

/**
 * Navegación de escritorio (desde 1280 px): sustituye a la barra superior. Orden de izquierda a derecha: esta barra, la lista de ofertas y el detalle. Abierta desde 1536 px
 * y reducida a íconos entre 1280 y 1535 px (se abre con un clic en el borde o con Cmd + B).
 */
export function AppSidebar({ tab, onTab, total, hasCv, onOpenCv, onAdded }: { tab: SidebarTab; onTab: (t: SidebarTab) => void; total: number | null; hasCv: boolean; onOpenCv: () => void; onAdded: (kind: "offer" | "company") => void }) {
  const name = useAccountName()
  const [unread, setUnread] = useState(0)
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([])

  useEffect(() => {
    let alive = true
    void getBell().then((d) => alive && d && setUnread(d.unread)).catch(() => {})
    fetch("/api/collections")
      .then((r) => r.json())
      .then((d: { collections?: { id: string; name: string }[] }) => alive && setCategories(d.collections ?? []))
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center justify-between gap-2">
          <Link href="/" className="flex min-w-0 items-center gap-2 px-2 py-1 text-sm font-medium">
            <Logo className="size-5 shrink-0" />
            <span className="truncate group-data-[collapsible=icon]:hidden">Sooosh</span>
          </Link>
          <SidebarTrigger className="group-data-[collapsible=icon]:hidden" aria-label="Contraer la barra lateral" />
        </div>
        <AddLink onChange={onAdded} sidebar />
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {VIEWS.map((v) => (
                <SidebarMenuItem key={v.id}>
                  <SidebarMenuButton isActive={tab === v.id} tooltip={v.label} onClick={() => onTab(v.id)}>
                    <v.icon aria-hidden />
                    <span>{v.label}</span>
                  </SidebarMenuButton>
                  {v.id === "ofertas" && total !== null && <SidebarMenuBadge>{total.toLocaleString("es-CO")}</SidebarMenuBadge>}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>Tu espacio</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {LINKS.map((l) => (
                <SidebarMenuItem key={l.href}>
                  <SidebarMenuButton tooltip={l.label} render={<Link href={l.href} />}>
                    <l.icon aria-hidden />
                    <span>{l.label}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
              <SidebarMenuItem>
                <SidebarMenuButton tooltip="Notificaciones" render={<Link href="/notificaciones" />}>
                  <BellIcon aria-hidden />
                  <span>Notificaciones</span>
                </SidebarMenuButton>
                {unread > 0 && <SidebarMenuBadge>{unread}</SidebarMenuBadge>}
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton tooltip={hasCv ? "Mi CV (cargado)" : "Subir mi CV"} onClick={onOpenCv}>
                  {hasCv ? <CheckIcon aria-hidden /> : <ArrowUpIcon aria-hidden />}
                  <span>{hasCv ? "Mi CV (cargado)" : "Subir mi CV"}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {categories.length > 0 && (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel>Tus categorías</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {categories.slice(0, 8).map((c) => (
                  <SidebarMenuItem key={c.id}>
                    <SidebarMenuButton render={<Link href="/mis-ofertas" />}>
                      <FolderIcon aria-hidden />
                      <span className="truncate">{c.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <div className="flex items-center gap-2">
          <AccountMenu />
          <span className="min-w-0 truncate text-sm group-data-[collapsible=icon]:hidden">{name}</span>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  )
}
