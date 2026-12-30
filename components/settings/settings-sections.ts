import type { AppIcon } from "@/components/icons"
import { BellIcon, FileTextIcon, PlugIcon, SettingsIcon, ShieldCheckIcon, UserRoundPenIcon } from "@/components/icons"

/** Las secciones de Ajustes (Juan, 30-dic-2026): una tarjeta de la cuadrícula y una URL propia cada una (`/ajustes/[id]`). Nombres según `docs/CONTENT-DESIGN.md`. */
export type SettingsSectionId = "perfil" | "cv" | "conexiones" | "avisos" | "cuenta" | "admin"
export const SETTINGS_SECTIONS: { id: SettingsSectionId; title: string; icon: AppIcon; admin?: boolean }[] = [
  { id: "perfil", title: "Perfil", icon: UserRoundPenIcon },
  { id: "cv", title: "CV", icon: FileTextIcon },
  { id: "conexiones", title: "Conexiones", icon: PlugIcon },
  { id: "avisos", title: "Avisos", icon: BellIcon },
  { id: "cuenta", title: "Cuenta", icon: ShieldCheckIcon },
  { id: "admin", title: "Admin", icon: SettingsIcon, admin: true },
]
export const settingsSection = (id: string) => SETTINGS_SECTIONS.find((s) => s.id === id)
