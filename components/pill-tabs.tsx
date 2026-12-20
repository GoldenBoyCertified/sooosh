import type { ComponentProps } from "react"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "cn"

/** Pestañas como botones: sin borde ni riel; solo la activa lleva fondo. Se usan con el `Tabs` de shadcn (Juan, 20-dic-2026). */
export function PillTabsList({ className, ...props }: ComponentProps<typeof TabsList>) {
  return <TabsList className={cn("gap-1 bg-transparent p-0 group-data-horizontal/tabs:h-auto", className)} {...props} />
}

export function PillTabsTrigger({ className, ...props }: ComponentProps<typeof TabsTrigger>) {
  return (
    <TabsTrigger
      className={cn(
        "h-9 flex-none rounded-full border-0 px-4 data-active:bg-muted group-data-[variant=default]/tabs-list:data-active:shadow-none dark:data-active:border-transparent dark:data-active:bg-muted pointer-coarse:h-11",
        className,
      )}
      {...props}
    />
  )
}
