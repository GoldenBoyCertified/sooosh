import { BellIcon, BookmarkIcon, BriefcaseBusinessIcon, Building2Icon, ScrollTextIcon } from "@/components/icons"

export type NavView = "ofertas" | "guardados" | "avisos" | "fuentes" | "registros"

/**
 * Las vistas principales, definidas UNA vez (docs/DESIGN-SYSTEM.md §«App instalable en el móvil»): la barra lateral del escritorio y la barra inferior del móvil leen esta lista,
 * así una vista nueva aparece en las dos y nunca se desalinean. `primary`: cabe en la barra inferior; el resto vive en «Más».
 */
export const NAV_VIEWS: { id: NavView; label: string; icon: typeof BriefcaseBusinessIcon; primary: boolean }[] = [
  { id: "ofertas", label: "Ofertas", icon: BriefcaseBusinessIcon, primary: true },
  { id: "guardados", label: "Guardados", icon: BookmarkIcon, primary: true },
  { id: "avisos", label: "Avisos", icon: BellIcon, primary: true },
  { id: "fuentes", label: "Fuentes", icon: Building2Icon, primary: true },
  { id: "registros", label: "Registros", icon: ScrollTextIcon, primary: false },
]
