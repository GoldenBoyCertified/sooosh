"use client"

import { SearchBar } from "@/components/jobs/search-bar"
import { NextSync } from "@/components/jobs/next-sync"
import { useEffect, useState, type ComponentProps, type ReactNode } from "react"
import Link from "next/link"
import { BellIcon, BellRingIcon, BookmarkIcon, BriefcaseBusinessIcon, Building2Icon, CheckIcon, FolderIcon, ArrowUpIcon, ScrollTextIcon, SettingsIcon, SlidersHorizontalIcon, UserRoundPenIcon } from "lucide-react"
import { getBell } from "@/app/notificaciones/actions"
import { AccountMenu } from "@/components/auth/account-menu"
import { Logo } from "@/components/brand/logo"
import { AddLink } from "@/components/jobs/link-box"
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

export type SidebarTab = "ofertas" | "guardados" | "fuentes" | "registros"

const VIEWS: { id: SidebarTab; label: string; icon: typeof BriefcaseBusinessIcon }[] = [
  { id: "ofertas", label: "Ofertas", icon: BriefcaseBusinessIcon },
  { id: "guardados", label: "Guardados", icon: BookmarkIcon },
  { id: "fuentes", label: "Fuentes", icon: Building2Icon },
  { id: "registros", label: "Registros", icon: ScrollTextIcon },
]

/**
 * Navegación de escritorio (desde 1280 px): sustituye a la barra superior. Orden de izquierda a derecha: esta barra, la lista de ofertas y el detalle. Siempre abierta y sin fondo
 * (Juan, 20-dic-2026).
 */
export function AppSidebar({ tab, onTab, total, hasCv, onOpenCv, onAdded, search, filters }: { /** el campo de búsqueda: cambia de texto y de alcance según la vista (Ofertas, Guardados, Fuentes, Registros) */ search: Omit<ComponentProps<typeof SearchBar>, "id" | "variant" | "filters">; /** solo en «Ofertas»: filtros activos y cómo se abre su panel */ filters?: { active: number; onOpen: () => void }; tab: SidebarTab; onTab: (t: SidebarTab) => void; total: number | null; hasCv: boolean; onOpenCv: () => void; onAdded: (kind: "offer" | "company") => void }) {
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
    <Sidebar collapsible="none" className="shrink-0">
      <SidebarHeader className="gap-2 p-2">
        <Link href="/" className="flex min-w-0 items-center gap-2 px-2 py-1 text-sm font-medium">
          <Logo className="size-5 shrink-0" />
          <span className="truncate">Sooosh</span>
        </Link>
        <SearchBar id="buscar" variant="sidebar" {...search} />
      </SidebarHeader>

      <SidebarContent className="gap-4 p-2">
        <NavGroup label="Explorar">
          <SidebarMenuItem>
            <AddLink onChange={onAdded} sidebar />
          </SidebarMenuItem>
          {VIEWS.map((v) => (
            <SidebarMenuItem key={v.id}>
              <SidebarMenuButton isActive={tab === v.id} onClick={() => onTab(v.id)}>
                <v.icon aria-hidden />
                <span>{v.label}</span>
              </SidebarMenuButton>
              {v.id === "ofertas" && total !== null && <SidebarMenuBadge>{total.toLocaleString("es-CO")}</SidebarMenuBadge>}
            </SidebarMenuItem>
          ))}
          {filters && (
            <SidebarMenuItem>
              <SidebarMenuButton onClick={filters.onOpen}>
                <SlidersHorizontalIcon aria-hidden />
                <span>Filtros</span>
              </SidebarMenuButton>
              {filters.active > 0 && <SidebarMenuBadge>{filters.active}</SidebarMenuBadge>}
            </SidebarMenuItem>
          )}
        </NavGroup>

        <NavGroup label="Tu espacio">
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/mis-ofertas" />}>
              <FolderIcon aria-hidden />
              <span>Mis ofertas</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/alertas" />}>
              <BellRingIcon aria-hidden />
              <span>Alertas</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/notificaciones" />}>
              <BellIcon aria-hidden />
              <span>Notificaciones</span>
            </SidebarMenuButton>
            {unread > 0 && <SidebarMenuBadge>{unread}</SidebarMenuBadge>}
          </SidebarMenuItem>
        </NavGroup>

        <NavGroup label="Perfil">
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/cv" />}>
              <UserRoundPenIcon aria-hidden />
              <span>Your resume</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={onOpenCv}>
              {hasCv ? <CheckIcon aria-hidden /> : <ArrowUpIcon aria-hidden />}
              <span>{hasCv ? "Mi CV (cargado)" : "Subir mi CV"}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/ajustes" />}>
              <SettingsIcon aria-hidden />
              <span>Ajustes</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </NavGroup>

        {categories.length > 0 && (
          <NavGroup label="Tus categorías">
            {categories.slice(0, 8).map((c) => (
              <SidebarMenuItem key={c.id}>
                <SidebarMenuButton render={<Link href="/mis-ofertas" />}>
                  <FolderIcon aria-hidden />
                  <span className="truncate">{c.name}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </NavGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="gap-2 p-2">
        <NextSync />
        <AccountMenu wide />
      </SidebarFooter>
    </Sidebar>
  )
}

/** Un grupo de la barra lateral: su título (`text-xs`) y sus filas separadas por 4 px (docs/DESIGN-SYSTEM.md §2); entre grupos, 16 px. */
function NavGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <SidebarGroup className="gap-1 p-0">
      <SidebarGroupLabel className="h-6 px-2">{label}</SidebarGroupLabel>
      <SidebarGroupContent>
        <SidebarMenu className="gap-1">{children}</SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
