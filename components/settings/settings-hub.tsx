"use client"

import { useState, type ReactNode } from "react"
import { ChevronRightIcon } from "@/components/icons"
import { LIST_ICON, ListGroup, ListRow, ListSep } from "@/components/common/grouped-list"
import { ResponsiveSheet } from "@/components/jobs/responsive-sheet"

/**
 * Ajustes como lista corta de filas agrupadas (Juan, 30-dic-2026: «carga cognitiva altísima»). Nada está abierto: cada fila muestra su nombre y un dato,
 * y al tocarla abre su contenido en la hoja de la app (ventana en escritorio, panel inferior en el móvil). Una fila con `href` navega en vez de abrir.
 * Reglas de la hoja: título y UNA descripción dentro de la zona con scroll, 24 px entre bloques, sin scroll horizontal.
 */
export type HubRow = { id: string; title: string; description: string; /** dato corto a la derecha de la fila */ summary?: string; href?: string; panel?: ReactNode }
export type HubGroup = { label: string; description: string; rows: HubRow[] }

export function SettingsHub({ groups }: { groups: HubGroup[] }) {
  const [open, setOpen] = useState<string | null>(null)
  const row = groups.flatMap((g) => g.rows).find((r) => r.id === open)
  return (
    <div className="flex flex-col gap-10">
      {groups.map((g) => (
        <ListGroup key={g.label} label={g.label} description={g.description}>
          {g.rows.map((r, i) => (
            <div key={r.id} className="contents">
              {i > 0 && <ListSep />}
              <ListRow
                label={r.title}
                href={r.href}
                onClick={r.href ? undefined : () => setOpen(r.id)}
                end={
                  <>
                    {r.summary && <span className="max-w-32 truncate text-sm text-muted-foreground">{r.summary}</span>}
                    <ChevronRightIcon aria-hidden className={`${LIST_ICON} text-muted-foreground`} />
                  </>
                }
              />
            </div>
          ))}
        </ListGroup>
      ))}
      <ResponsiveSheet open={!!row?.panel} onOpenChange={(o) => !o && setOpen(null)}>
        {({ Header, Title, Description }) =>
          row?.panel ? (
            <div className="flex min-h-0 flex-1 flex-col gap-6 no-scrollbar overflow-y-auto overflow-x-hidden py-1">
              <Header className="gap-1 p-0 text-left">
                <Title className="text-xl font-medium">{row.title}</Title>
                <Description className="text-base">{row.description}</Description>
              </Header>
              {row.panel}
            </div>
          ) : null
        }
      </ResponsiveSheet>
    </div>
  )
}
