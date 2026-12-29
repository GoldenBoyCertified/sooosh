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

/** Solo en el móvil: «Your resume» y «Ajustes» también son pestañas de la misma pantalla (Juan, 28-dic-2026: el título elegido carga su contenido abajo, no abre otra página). */
export type MobileTab = NavView | "resume" | "ajustes"
export const MOBILE_TABS: { id: MobileTab; label: string }[] = [...NAV_VIEWS.map((v) => ({ id: v.id, label: v.label })), { id: "resume", label: "Your resume" }, { id: "ajustes", label: "Ajustes" }]
