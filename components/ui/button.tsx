import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { Children, Fragment, type ReactNode } from "react"
import { cn } from "cn"

const buttonVariants = cva(
  "group/button relative inline-flex max-w-full min-w-0 shrink-0 items-center justify-center border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none pointer-coarse:after:absolute pointer-coarse:after:top-1/2 pointer-coarse:after:left-1/2 pointer-coarse:after:size-11 pointer-coarse:after:min-h-full pointer-coarse:after:min-w-full pointer-coarse:after:-translate-1/2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        // Regla de Juan (20-dic-2026): ningún botón lleva borde. `outline` se conserva como nombre y se ve como `secondary` (relleno suave).
        outline:
          "bg-secondary text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        // En pantallas táctiles (`pointer-coarse`) todo crece (Juan, 28-dic-2026: «más maximalismo» en el móvil): botón normal 48 px con texto `text-base`, pequeño 44 px, mínimo 36 px.
        default:
          "h-9 gap-1.5 rounded-md px-3.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 pointer-coarse:h-12 pointer-coarse:gap-2 pointer-coarse:rounded-lg pointer-coarse:px-5 pointer-coarse:text-base pointer-coarse:[&_svg:not([class*='size-'])]:size-5",
        xs: "h-6 gap-1 rounded-sm px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3 pointer-coarse:h-9 pointer-coarse:rounded-md pointer-coarse:px-3 pointer-coarse:text-sm pointer-coarse:[&_svg:not([class*='size-'])]:size-4",
        sm: "h-7 gap-1 rounded-sm px-2.5 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5 pointer-coarse:h-11 pointer-coarse:gap-1.5 pointer-coarse:rounded-lg pointer-coarse:px-4 pointer-coarse:text-sm pointer-coarse:[&_svg:not([class*='size-'])]:size-4",
        lg: "h-9 gap-1.5 rounded-md px-3.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 pointer-coarse:h-12 pointer-coarse:gap-2 pointer-coarse:rounded-lg pointer-coarse:px-5 pointer-coarse:text-base pointer-coarse:[&_svg:not([class*='size-'])]:size-5",
        /** Botón principal de una portada (44 px, texto `text-base`; pedido por Juan el 27-nov-2026). Ya cumple el área táctil de 44 px. */
        xl: "h-11 gap-2 rounded-lg px-5 text-base has-data-[icon=inline-end]:pr-3.5 has-data-[icon=inline-start]:pl-3.5 pointer-coarse:h-14 pointer-coarse:px-6",
        icon: "size-9 rounded-md pointer-coarse:size-12 pointer-coarse:rounded-lg pointer-coarse:[&_svg:not([class*='size-'])]:size-5",
        "icon-xs":
          "size-6 rounded-sm [&_svg:not([class*='size-'])]:size-3 pointer-coarse:size-9 pointer-coarse:rounded-md pointer-coarse:[&_svg:not([class*='size-'])]:size-4",
        "icon-sm":
          "size-7 rounded-sm pointer-coarse:size-11 pointer-coarse:rounded-lg pointer-coarse:[&_svg:not([class*='size-'])]:size-5",
        "icon-lg": "size-10 rounded-lg pointer-coarse:size-12 pointer-coarse:[&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

/**
 * Regla (Juan, 1-dic-2026): el texto de un botón va SIEMPRE en una línea. Si no cabe, se recorta con «…» (nunca se parte ni se sale del botón): el texto suelto se envuelve en un `span`
 * con `truncate`. Lo que ya es un elemento (íconos, spans) se deja tal cual. Un botón con un nombre largo que viene de datos debe además tener un texto corto que ya quepa.
 */
function oneLine(children: ReactNode): ReactNode {
  const out: ReactNode[] = []
  let run: (string | number)[] = []
  const flush = () => {
    if (run.length) out.push(<span key={`t${out.length}`} className="min-w-0 truncate">{run.join("")}</span>)
    run = []
  }
  for (const c of Children.toArray(children)) {
    if (typeof c === "string" || typeof c === "number") run.push(c)
    else {
      flush()
      out.push(<Fragment key={`e${out.length}`}>{c}</Fragment>)
    }
  }
  flush()
  return out
}

function Button({
  className,
  variant = "default",
  size = "default",
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    >
      {typeof children === "function" ? children : oneLine(children as ReactNode)}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
