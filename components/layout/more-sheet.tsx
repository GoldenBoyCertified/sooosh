"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { ArrowUpIcon, CheckIcon, FolderIcon, PlusIcon, SearchIcon, SettingsIcon, SlidersHorizontalIcon, UserRoundPenIcon } from "@/components/icons"
import { AccountMenu } from "@/components/auth/account-menu"
import { NAV_VIEWS, type MobileTab } from "@/components/layout/nav-views"
import { Badge } from "@/components/ui/badge"
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer"
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "@/components/ui/item"
import { PALETTE_EVENT } from "@/lib/palette/commands"
import type { Collection } from "@/lib/tracking/collections-shared"

/**
 * El menú del móvil (Juan, 28-dic-2026): ya no hay barra inferior; TODO vive aquí, tras los tres puntos del buscador. Es una hoja de listas agrupadas al estilo de Ajustes de iOS:
 * un asa para arrastrar, grupos con un rótulo corto, cada grupo en una pastilla de fondo sólido y filas de 48 px con ícono, nombre y, a la derecha, un dato (contador o marca).
 * Espacios: 24 px entre grupos, 8 px entre el rótulo y su pastilla; radios concéntricos (pastilla `rounded-xl` con 4 px de relleno, fila `rounded-lg`).
 * Hecho con `Item` y `Drawer` de shadcn, sin CSS propio.
 */
function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="px-3 text-xs font-normal text-muted-foreground">{label}</h3>
      <ItemGroup role="group" aria-label={label} className="gap-0 rounded-xl bg-background p-1">{children}</ItemGroup>
    </section>
  )
}

/** Una fila: botón o enlace con la misma anatomía (ícono · nombre · dato a la derecha). */
function Row({ icon, label, onClick, href, current, end }: { icon: ReactNode; label: string; onClick?: () => void; href?: string; current?: boolean; end?: ReactNode }) {
  const body = (
    <>
      <ItemMedia variant="icon" className="text-muted-foreground">{icon}</ItemMedia>
      <ItemContent>
        <ItemTitle className="w-full">
          <span className="min-w-0 truncate">{label}</span>
        </ItemTitle>
      </ItemContent>
      {(end || current) && <ItemActions>{end}{current && <CheckIcon aria-hidden className="size-4 text-muted-foreground" />}</ItemActions>}
    </>
  )
  const cls = "min-h-12 w-full cursor-pointer flex-nowrap rounded-lg text-left hover:bg-muted focus-visible:ring-inset"
  return href ? (
    <Item size="default" render={<Link href={href} />} className={cls}>{body}</Item>
  ) : (
    <Item size="default" render={<button type="button" aria-current={current ? "page" : undefined} onClick={onClick} />} className={cls}>{body}</Item>
  )
}

const Sep = () => (
  <div className="px-3" role="presentation">
    <ItemSeparator className="my-0 bg-border/60" />
  </div>
)
const ICON = "size-5"

export function MoreSheet({ open, onOpenChange, tab, onTab, hasCv, onOpenCv, categories, category, onCategory, onNewCategory, onAdd, onFilters, filtersActive = 0, unread = 0 }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  tab: MobileTab
  onTab: (v: MobileTab) => void
  hasCv: boolean
  onOpenCv: () => void
  categories: Collection[]
  category: string | null
  onCategory: (id: string) => void
  onNewCategory: () => void
  /** acciones de la pantalla: agregar un enlace y abrir los filtros */
  onAdd?: () => void
  onFilters?: () => void
  filtersActive?: number
  /** avisos sin leer (contador junto a «Avisos») */
  unread?: number
}) {
  const close = (fn: () => void) => () => (onOpenChange(false), fn())
  const actions = [
    onAdd && <Row key="add" icon={<PlusIcon className={ICON} aria-hidden />} label="Agregar enlace" onClick={close(onAdd)} />,
    onFilters && (
      <Row key="filters" icon={<SlidersHorizontalIcon className={ICON} aria-hidden />} label="Filtros" onClick={close(onFilters)} end={filtersActive > 0 ? <Badge variant="secondary">{filtersActive}</Badge> : undefined} />
    ),
    <Row key="search" icon={<SearchIcon className={ICON} aria-hidden />} label="Buscar en Sooosh" onClick={close(() => window.dispatchEvent(new Event(PALETTE_EVENT)))} />,
  ].filter(Boolean)
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        {/* Asa de arrastre: el único adorno; el título existe para lectores de pantalla. */}
        <div aria-hidden className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-muted-foreground/30" />
        <DrawerTitle className="sr-only">Menú</DrawerTitle>
        <DrawerDescription className="sr-only">Vistas, acciones, tu perfil y tus categorías.</DrawerDescription>
        <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto overflow-x-hidden p-4 pt-6 pb-6">
          <Group label="Ir a">
            {NAV_VIEWS.map((v, i) => (
              <div key={v.id} className="contents">
                {i > 0 && <Sep />}
                <Row
                  icon={<v.icon className={ICON} aria-hidden />}
                  label={v.label}
                  current={tab === v.id}
                  onClick={close(() => onTab(v.id))}
                  end={v.id === "avisos" && unread > 0 ? <Badge aria-label={`${unread} sin leer`}>{unread > 9 ? "9+" : unread}</Badge> : undefined}
                />
              </div>
            ))}
          </Group>
          <Group label="Acciones">
            {actions.map((a, i) => (
              <div key={i} className="contents">
                {i > 0 && <Sep />}
                {a}
              </div>
            ))}
          </Group>
          <Group label="Tu perfil">
            <Row icon={<UserRoundPenIcon className={ICON} aria-hidden />} label="Your resume" current={tab === "resume"} onClick={close(() => onTab("resume"))} />
            <Sep />
            <Row icon={hasCv ? <CheckIcon className={ICON} aria-hidden /> : <ArrowUpIcon className={ICON} aria-hidden />} label={hasCv ? "Mi CV (cargado)" : "Subir mi CV"} onClick={close(onOpenCv)} />
            <Sep />
            <Row icon={<SettingsIcon className={ICON} aria-hidden />} label="Ajustes" current={tab === "ajustes"} onClick={close(() => onTab("ajustes"))} />
          </Group>
          <Group label="Categorías">
            {categories.slice(0, 8).map((c) => (
              <div key={c.id} className="contents">
                <Row icon={<FolderIcon className={ICON} aria-hidden />} label={c.name} current={tab === "guardados" && category === c.id} onClick={close(() => onCategory(c.id))} />
                <Sep />
              </div>
            ))}
            <Row icon={<PlusIcon className={ICON} aria-hidden />} label="Nueva categoría" onClick={close(onNewCategory)} />
          </Group>
          <AccountMenu wide />
        </div>
      </DrawerContent>
    </Drawer>
  )
}
