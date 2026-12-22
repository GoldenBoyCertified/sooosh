"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      containerAriaLabel="Notificaciones"
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "transparent",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
          icon: "hidden!",
          // Sonner trae su propia escala (13 px, botones de 24 px): se alinea con la de la app y con el objetivo táctil de 44 px (QA 22-dic-2026).
          title: "text-sm!",
          description: "text-xs!",
          actionButton: "h-9! rounded-full! bg-primary! px-3! text-sm! font-medium! text-primary-foreground! pointer-coarse:h-11!",
          cancelButton: "h-9! rounded-full! bg-secondary! px-3! text-sm! font-medium! text-secondary-foreground! pointer-coarse:h-11!",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
