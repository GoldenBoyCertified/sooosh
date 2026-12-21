"use client"

import { SearchBar } from "@/components/jobs/search-bar"
import { NextSync } from "@/components/jobs/next-sync"
import { useEffect, useState, type ComponentProps, type ReactNode } from "react"
import Link from "next/link"
import { BellIcon, BookmarkIcon, BriefcaseBusinessIcon, Building2Icon, CheckIcon, FolderIcon, ArrowUpIcon, ScrollTextIcon, SettingsIcon, PlusIcon, SlidersHorizontalIcon, UserRoundPenIcon } from "lucide-react"
import { addCollection } from "@/app/mis-ofertas/actions"
import { CollectionDialog } from "@/components/tracking/tracked-offers"
import type { Collection } from "@/lib/tracking/collections-shared"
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"

export type SidebarTab = "ofertas" | "guardados" | "avisos" | "fuentes" | "registros"

const VIEWS: { id: SidebarTab; label: string; icon: typeof BriefcaseBusinessIcon }[] = [
  { id: "ofertas", label: "Ofertas", icon: BriefcaseBusinessIcon },
  { id: "guardados", label: "Guardados", icon: BookmarkIcon },
  { id: "avisos", label: "Avisos", icon: BellIcon },
  { id: "fuentes", label: "Fuentes", icon: Building2Icon },
  { id: "registros", label: "Registros", icon: ScrollTextIcon },
]

/**
 * Navegación de escritorio (desde 1280 px): sustituye a la barra superior. Orden de izquierda a derecha: esta barra, la lista de ofertas y el detalle. Siempre abierta y sin fondo
 * (Juan, 20-dic-2026).
 */
export function AppSidebar({ tab, onTab, total, hasCv, onOpenCv, onAdded, search, filters, categories, category, onCategory, onCategoriesChanged, unreadNow }: { /** el conteo de sin leer que ya conoce la vista «Avisos» (más fresco que el de la campana) */ unreadNow?: number | null; /** las categorías de la persona (se leen en `JobSearch`, que también las usa «Guardados») */ categories: Collection[]; category: string | null; onCategory: (id: string) => void; onCategoriesChanged: () => void; /** el campo de búsqueda: cambia de texto y de alcance según la vista (Ofertas, Guardados, Fuentes, Registros) */ search: Omit<ComponentProps<typeof SearchBar>, "id" | "variant" | "filters">; /** solo en «Ofertas»: filtros activos y cómo se abre su panel */ filters?: { active: number; onOpen: () => void }; tab: SidebarTab; onTab: (t: SidebarTab) => void; total: number | null; hasCv: boolean; onOpenCv: () => void; onAdded: (kind: "offer" | "company") => void }) {
  const [unread, setUnread] = useState(0)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    let alive = true
    void getBell().then((d) => alive && d && setUnread(d.unread)).catch(() => {})
    return () => {
      alive = false
    }
  }, [])

  return (
    <Sidebar collapsible="none" className="shrink-0">
      <SidebarHeader className="gap-4 p-2">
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
              {v.id === "avisos" && (unreadNow ?? unread) > 0 && <SidebarMenuBadge>{unreadNow ?? unread}</SidebarMenuBadge>}
              {/* Las opciones propias de una vista cuelgan de ella, con sangría, y solo existen mientras estás en ella: aparecen con movimiento y desenfoque (Juan, 21-dic-2026). */}
              {v.id === "ofertas" && filters && (
                <SidebarMenuSub className="motion-safe:transition-all motion-safe:duration-300 motion-safe:starting:-translate-y-1 motion-safe:starting:opacity-0 motion-safe:starting:blur-sm">
                  <SidebarMenuSubItem>
                    <SidebarMenuSubButton render={<button type="button" onClick={filters.onOpen} />}>
                      <SlidersHorizontalIcon aria-hidden />
                      <span>Filtros</span>
                      {filters.active > 0 && <span className="ml-auto text-xs text-muted-foreground">{filters.active}</span>}
                    </SidebarMenuSubButton>
                  </SidebarMenuSubItem>
                </SidebarMenuSub>
              )}
            </SidebarMenuItem>
          ))}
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

        <NavGroup label="Tus categorías">
          {categories.slice(0, 8).map((c) => (
            <SidebarMenuItem key={c.id}>
              <SidebarMenuButton isActive={tab === "guardados" && category === c.id} onClick={() => onCategory(c.id)}>
                <FolderIcon aria-hidden />
                <span className="truncate">{c.name}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
          <SidebarMenuItem>
            <SidebarMenuButton onClick={() => setCreating(true)}>
              <PlusIcon aria-hidden />
              <span>Nueva categoría</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </NavGroup>
        <CollectionDialog open={creating} onOpenChange={setCreating} onSubmit={async (n) => { const r = await addCollection(n); if (r.ok) onCategoriesChanged(); return r }} />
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
