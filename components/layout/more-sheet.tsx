"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowUpIcon, CheckIcon, FolderIcon, PlusIcon, SearchIcon, SettingsIcon, SlidersHorizontalIcon, UserRoundPenIcon } from "@/components/icons"
import { AccountMenu } from "@/components/auth/account-menu"
import { NAV_VIEWS, type NavView } from "@/components/layout/nav-views"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { Separator } from "@/components/ui/separator"
import { PALETTE_EVENT } from "@/lib/palette/commands"
import type { Collection } from "@/lib/tracking/collections-shared"
import { cn } from "cn"

const ROW = "flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg px-2 text-left text-sm hover:bg-muted"

function Row({ children, onClick, href, active }: { children: ReactNode; onClick?: () => void; href?: string; active?: boolean }) {
  const cls = cn(ROW, active && "bg-muted font-medium")
  return href ? (
    <Link href={href} className={cls}>{children}</Link>
  ) : (
    <button type="button" className={cls} aria-current={active ? "page" : undefined} onClick={onClick}>{children}</button>
  )
}

/** «Más» del móvil: lo que en el escritorio vive en la barra lateral y no cabe en la barra inferior (mismas filas, mismo orden). */
export function MoreSheet({ open, onOpenChange, tab, onTab, hasCv, onOpenCv, categories, category, onCategory, onNewCategory, onAdd, onFilters, filtersActive = 0 }: {
  /** acciones de la pantalla (las que antes eran botones sueltos arriba): agregar un enlace y abrir los filtros */
  onAdd?: () => void
  onFilters?: () => void
  filtersActive?: number
  open: boolean
  onOpenChange: (open: boolean) => void
  tab: NavView
  onTab: (v: NavView) => void
  hasCv: boolean
  onOpenCv: () => void
  categories: Collection[]
  category: string | null
  onCategory: (id: string) => void
  onNewCategory: () => void
}) {
  const close = (fn: () => void) => () => (onOpenChange(false), fn())
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-4/5">
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-4 pt-0">
          <DrawerHeader className="p-0 text-left">
            <DrawerTitle>Opciones</DrawerTitle>
            <DrawerDescription>Acciones, tu perfil y el resto de vistas.</DrawerDescription>
          </DrawerHeader>
          {(onAdd || onFilters) && (
            <>
              <div className="flex flex-col gap-1" aria-label="Acciones" role="group">
                {onAdd && (
                  <Row onClick={close(onAdd)}>
                    <PlusIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 truncate">Agregar enlace</span>
                  </Row>
                )}
                {onFilters && (
                  <Row onClick={close(onFilters)}>
                    <SlidersHorizontalIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 truncate">Filtros{filtersActive > 0 ? ` (${filtersActive})` : ""}</span>
                  </Row>
                )}
              </div>
              <Separator />
            </>
          )}
          <div className="flex flex-col gap-1">
            {NAV_VIEWS.filter((v) => !v.primary).map((v) => (
              <Row key={v.id} active={tab === v.id} onClick={close(() => onTab(v.id))}>
                <v.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 truncate">{v.label}</span>
              </Row>
            ))}
            <Row onClick={close(() => window.dispatchEvent(new Event(PALETTE_EVENT)))}>
              <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 truncate">Buscar en Sooosh</span>
            </Row>
          </div>
          <Separator />
          <div className="flex flex-col gap-1" aria-label="Perfil" role="group">
            <Row href="/cv">
              <UserRoundPenIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 truncate">Your resume</span>
            </Row>
            <Row onClick={close(onOpenCv)}>
              {hasCv ? <CheckIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <ArrowUpIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
              <span className="min-w-0 truncate">{hasCv ? "Mi CV (cargado)" : "Subir mi CV"}</span>
            </Row>
            <Row href="/ajustes">
              <SettingsIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 truncate">Ajustes</span>
            </Row>
          </div>
          <Separator />
          <div className="flex flex-col gap-1" aria-label="Tus categorías" role="group">
            {categories.slice(0, 8).map((c) => (
              <Row key={c.id} active={tab === "guardados" && category === c.id} onClick={close(() => onCategory(c.id))}>
                <FolderIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="min-w-0 truncate">{c.name}</span>
              </Row>
            ))}
            <Row onClick={close(onNewCategory)}>
              <PlusIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="min-w-0 truncate">Nueva categoría</span>
            </Row>
          </div>
          <Separator />
          <AccountMenu wide />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
