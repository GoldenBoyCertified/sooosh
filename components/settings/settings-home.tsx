import Link from "next/link"
import { SETTINGS_SECTIONS } from "@/components/settings/settings-sections"

/** Inicio de Ajustes: cuadrícula de 3 tarjetas por fila, ícono arriba y nombre debajo (Juan, 30-dic-2026). Cada una lleva a su URL. */
export function SettingsHome({ admin }: { admin: boolean }) {
  return (
    <nav aria-label="Ajustes" className="grid grid-cols-3 gap-2">
      {SETTINGS_SECTIONS.filter((s) => !s.admin || admin).map(({ id, title, icon: Icon }) => (
        <Link key={id} href={`/ajustes/${id}`} className="flex min-h-28 min-w-0 flex-col items-center justify-center gap-2 rounded-xl bg-muted p-2 text-center transition-colors duration-150 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring">
          <Icon aria-hidden className="size-6 text-muted-foreground" />
          <span className="max-w-full truncate text-sm font-medium">{title}</span>
        </Link>
      ))}
    </nav>
  )
}
