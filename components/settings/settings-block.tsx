import type { ReactNode } from "react"

/** Una sección dentro de una pantalla de Ajustes: título grande y descripción, a todo el ancho, separada de la siguiente por la línea gris tenue de «Ofertas» (sin caja ni relleno propio). */
export function SettingsBlock({ id, title, description, children }: { id?: string; title: string; description: string; children: ReactNode }) {
  return (
    <section id={id} aria-label={title} className="flex scroll-mt-24 flex-col gap-6 border-b border-foreground/5 py-10 first:pt-0 last:border-b-0">
      <div className="flex flex-col gap-2">
        <h2 className="text-4xl leading-tight font-semibold tracking-tight break-words">{title}</h2>
        <p className="text-base text-muted-foreground">{description}</p>
      </div>
      {children}
    </section>
  )
}
