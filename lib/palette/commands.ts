/** Las órdenes fijas de la paleta (⌘K / Ctrl+K). Solo datos: la paleta los pinta y la prueba los valida. */
export type PaletteCommand = { id: string; group: "Ir a" | "Acciones"; label: string; hint?: string; href: string; /** palabras extra para encontrarla */ keywords?: string[] }

export const PALETTE_EVENT = "sooosh:palette"

export const COMMANDS: PaletteCommand[] = [
  { id: "ofertas", group: "Ir a", label: "Ofertas", hint: "El buscador", href: "/ofertas", keywords: ["buscar", "empleos", "trabajos"] },
  { id: "guardados", group: "Ir a", label: "Guardados", hint: "Tus ofertas y empresas", href: "/ofertas?tab=guardados", keywords: ["semana", "favoritas", "empresas que sigo"] },
  { id: "avisos", group: "Ir a", label: "Avisos", hint: "Notificaciones y alertas", href: "/ofertas?tab=avisos", keywords: ["notificaciones", "alertas"] },
  { id: "fuentes", group: "Ir a", label: "Fuentes", hint: "De dónde salen las ofertas", href: "/ofertas?tab=fuentes", keywords: ["portales", "empresas", "ats"] },
  { id: "registros", group: "Ir a", label: "Registros", hint: "Actualizaciones de las últimas semanas", href: "/ofertas?tab=registros", keywords: ["logs", "historial", "sincronización"] },
  { id: "cv", group: "Ir a", label: "Your resume", hint: "Tu perfil profesional", href: "/cv", keywords: ["perfil", "hoja de vida", "curriculum"] },
  { id: "inicio", group: "Ir a", label: "Optimizar mi CV", hint: "Subir un CV y adaptarlo", href: "/", keywords: ["ats", "subir cv", "adaptar"] },
  { id: "historias", group: "Ir a", label: "Mis historias", hint: "Logros para postular", href: "/historias", keywords: ["logros", "stories"] },
  { id: "ajustes", group: "Ir a", label: "Ajustes", hint: "Perfil, cuenta y datos", href: "/ajustes", keywords: ["configuración", "preferencias", "cuenta"] },
  { id: "nueva-alerta", group: "Acciones", label: "Crear una alerta", hint: "Avisos de ofertas nuevas", href: "/ofertas?tab=avisos", keywords: ["nueva", "avísame"] },
  { id: "atajo", group: "Acciones", label: "Guardar desde LinkedIn (Atajo)", hint: "Clave y descarga del Atajo", href: "/ajustes/conexiones#atajo", keywords: ["compartir", "linkedin", "clave", "shortcut"] },
  { id: "asistente", group: "Acciones", label: "Conectar mi asistente de IA", hint: "Clave y comando (MCP)", href: "/ajustes/conexiones#asistente", keywords: ["claude", "chatgpt", "mcp", "api", "clave"] },
  { id: "push", group: "Acciones", label: "Activar notificaciones", hint: "En este dispositivo", href: "/ajustes/avisos", keywords: ["push", "avisos del teléfono"] },
]

/** Un enlace a una pestaña de `/ofertas` estando ya en `/ofertas` necesita recargar (la pestaña se lee al abrir); el resto navega normal. */
export const needsReload = (href: string, pathname: string) => href.startsWith("/ofertas?") && pathname === "/ofertas"
