"use client"

import { EllipsisIcon } from "@/components/icons"
import { NAV_VIEWS, type NavView } from "@/components/layout/nav-views"
import { cn } from "cn"

const ITEM = "relative flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset"

/** Barra de navegación inferior del móvil y la tableta: las mismas vistas que la barra lateral (`NAV_VIEWS`) y «Más» para el resto. */
export function BottomNav({ tab, onTab, unread, moreActive, onMore }: { tab: NavView; onTab: (v: NavView) => void; unread: number; /** la vista actual vive dentro de «Más» (p. ej. Registros) */ moreActive: boolean; onMore: () => void }) {
  return (
    <nav aria-label="Vistas" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border/60 bg-background">
      {NAV_VIEWS.filter((v) => v.primary).map((v) => {
        const active = tab === v.id
        return (
          <button key={v.id} type="button" aria-current={active ? "page" : undefined} className={cn(ITEM, active ? "text-foreground" : "text-muted-foreground")} onClick={() => onTab(v.id)}>
            <span className="relative">
              <v.icon className="size-5" aria-hidden />
              {v.id === "avisos" && unread > 0 && (
                <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-xs leading-none text-primary-foreground" aria-label={`${unread} sin leer`}>
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </span>
            <span className="max-w-full truncate">{v.label}</span>
          </button>
        )
      })}
      <button type="button" aria-haspopup="dialog" aria-current={moreActive ? "page" : undefined} className={cn(ITEM, moreActive ? "text-foreground" : "text-muted-foreground")} onClick={onMore}>
        <EllipsisIcon className="size-5" aria-hidden />
        <span>Más</span>
      </button>
    </nav>
  )
}
