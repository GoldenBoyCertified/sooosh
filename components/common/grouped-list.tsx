import type { ReactNode } from "react"
import Link from "next/link"
import { CheckIcon } from "@/components/icons"
import { Item, ItemActions, ItemContent, ItemGroup, ItemMedia, ItemSeparator, ItemTitle } from "@/components/ui/item"

/**
 * Lista agrupada al estilo de Ajustes de iOS (Juan, 28-dic-2026): la usan el menú «Más» y Ajustes. Cada grupo es una pastilla de fondo sólido con filas de 48 px
 * (nombre · dato a la derecha; el ícono es opcional y por defecto no se usa), 16 px entre el título de sección y su pastilla y radios concéntricos (pastilla `rounded-xl` con 4 px de relleno, fila `rounded-lg`).
 * Hecho con `Item` de shadcn, sin CSS propio. Una pantalla con grupos de filas usa ESTOS componentes; no copia sus clases.
 */
export function ListGroup({ label, description, children }: { label: string; /** una línea bajo el título: toda sección lleva título grande y descripción (Juan, 30-dic-2026) */ description?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-4xl leading-tight font-semibold tracking-tight break-words">{label}</h3>
        {description && <p className="text-base text-muted-foreground">{description}</p>}
      </div>
      <ItemGroup role="group" aria-label={label} className="gap-0 rounded-xl bg-background p-1">{children}</ItemGroup>
    </section>
  )
}

/** Una fila: botón o enlace con la misma anatomía (ícono · nombre · dato a la derecha). */
export function ListRow({ id, icon, label, onClick, href, current, end, expanded, controls }: { id?: string; /** sin ícono, la fila arranca con el nombre */ icon?: ReactNode; label: string; onClick?: () => void; href?: string; current?: boolean; end?: ReactNode; /** fila que despliega algo debajo: dice si está abierto */ expanded?: boolean; controls?: string }) {
  const body = (
    <>
      {icon && <ItemMedia variant="icon" className="text-muted-foreground">{icon}</ItemMedia>}
      <ItemContent>
        <ItemTitle className="w-full">
          <span className="min-w-0 truncate text-base">{label}</span>
        </ItemTitle>
      </ItemContent>
      {(end || current) && <ItemActions>{end}{current && <CheckIcon aria-hidden className="size-4 text-muted-foreground" />}</ItemActions>}
    </>
  )
  const cls = "min-h-12 w-full cursor-pointer flex-nowrap rounded-lg text-left hover:bg-muted focus-visible:ring-inset"
  return href ? (
    <Item size="default" render={<Link href={href} />} className={cls}>{body}</Item>
  ) : (
    <Item size="default" render={<button type="button" id={id} aria-current={current ? "page" : undefined} aria-expanded={expanded} aria-controls={controls} onClick={onClick} />} className={cls}>{body}</Item>
  )
}

export const ListSep = () => (
  <div className="px-3" role="presentation">
    <ItemSeparator className="my-0 bg-border/60" />
  </div>
)
export const LIST_ICON = "size-5"
