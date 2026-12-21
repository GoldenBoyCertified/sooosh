import { SearchIcon, SlidersHorizontalIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { GLASS } from "@/lib/layout"
import { cn } from "cn"

/**
 * El buscador: campo y, si hay filtros, su botón. El campo y el botón miden lo mismo (44 px) en TODOS los anchos (docs/DESIGN-SYSTEM.md §2). Lo usan el buscador de arriba
 * (móvil y tableta, y la lista de escritorio) y el flotante; solo cambia `id` para que no se repita en la página.
 */
export function SearchBar({
  id,
  value,
  onChange,
  onEnter,
  placeholder,
  label,
  filters,
  variant = "bar",
}: {
  id: string
  value: string
  onChange: (value: string) => void
  onEnter?: () => void
  placeholder: string
  label: string
  /** el botón de filtros (solo en «Ofertas»): cuántos hay activos y cómo se abre el panel */
  filters?: { active: number; onOpen: () => void }
  /** `bar`: el buscador flotante (44 px, cristal). `sidebar`: el de la barra lateral (36 px, fondo y borde apenas distintos del de la app, esquinas `rounded-xl`) */
  variant?: "bar" | "sidebar"
}) {
  return (
    <div className={cn("flex w-full items-center gap-2", variant === "bar" && "max-w-2xl")}>
      <div className="relative min-w-0 flex-1">
        <SearchIcon className={cn("pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted-foreground", variant === "sidebar" ? "left-3" : "left-3.5")} aria-hidden />
        <Input
          id={id}
          type="search"
          aria-label={label}
          className={variant === "sidebar" ? "h-9 rounded-xl border-border/60 bg-muted/40 pl-9 text-sm dark:bg-muted/40" : cn("h-11 pl-10", GLASS)}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && onEnter?.()}
          enterKeyHint="search"
        />
      </div>
      {filters && (
        <Button variant="secondary" size="icon-lg" aria-label={filters.active > 0 ? `Filtros (${filters.active} activos)` : "Filtros"} className={cn("relative size-11 shrink-0 rounded-full hover:bg-accent/60", GLASS)} onClick={filters.onOpen}>
          <SlidersHorizontalIcon aria-hidden />
          {filters.active > 0 && (
            <Badge className="absolute -top-1 -right-1 size-4 justify-center px-0 text-xs" aria-hidden>
              {filters.active}
            </Badge>
          )}
        </Button>
      )}
    </div>
  )
}
