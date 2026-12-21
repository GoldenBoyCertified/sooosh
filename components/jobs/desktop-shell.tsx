"use client"

import type { ComponentProps, CSSProperties, ReactNode } from "react"
import { AppSidebar } from "@/components/jobs/app-sidebar"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { TooltipProvider } from "@/components/ui/tooltip"

/** La estructura de escritorio (≥ 1280 px): barra lateral siempre abierta a la izquierda y, a su derecha, la pantalla (lista y detalle). docs/DESIGN-SYSTEM.md §4. */
export function DesktopShell({ children, ...sidebar }: ComponentProps<typeof AppSidebar> & { children: ReactNode }) {
  return (
    <TooltipProvider>
      <SidebarProvider defaultOpen className="h-dvh min-h-0 overflow-hidden" style={{ "--sidebar-width": "15.4rem" } as CSSProperties}>
        <AppSidebar {...sidebar} />
        <SidebarInset className="min-h-0 overflow-hidden">{children}</SidebarInset>
      </SidebarProvider>
    </TooltipProvider>
  )
}
