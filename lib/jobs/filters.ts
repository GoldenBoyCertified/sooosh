/** Las opciones de los filtros del buscador (contrato, nivel, habilidades). El servidor solo acepta estos identificadores. */
export const EMPLOYMENT_FILTERS = [
  { id: "completo", label: "Tiempo completo", values: ["Tiempo completo", "Indefinido"] },
  { id: "medio", label: "Medio tiempo", values: ["Medio tiempo"] },
  { id: "contrato", label: "Contrato", values: ["Contrato", "Temporal"] },
  { id: "practicas", label: "Prácticas", values: ["Prácticas"] },
] as const

export const LEVEL_FILTERS = [
  { id: "practicante", label: "Practicante" },
  { id: "junior", label: "Junior" },
  { id: "semi-senior", label: "Semi-senior" },
  { id: "senior", label: "Senior" },
  { id: "lead", label: "Lead" },
  { id: "directivo", label: "Directivo" },
] as const

/** Las habilidades técnicas que más piden las ofertas activas (medido el 20-dic-2026); coinciden con el texto guardado en cada oferta. */
export const SKILL_FILTERS = ["SQL", "Python", "JavaScript", "TypeScript", "React", "Java", "AWS", "Azure", "Docker", "Kubernetes", "DevOps", "Diseño UX/UI", "Análisis de datos", "Visualización de datos", "Gestión de producto", "Metodologías ágiles"] as const

export const EMPLOYMENT_IDS = EMPLOYMENT_FILTERS.map((e) => e.id) as [string, ...string[]]
export const LEVEL_IDS = LEVEL_FILTERS.map((l) => l.id) as [string, ...string[]]

/** De los identificadores a los textos que hay en la base. */
export const employmentValues = (ids: readonly string[]): string[] => EMPLOYMENT_FILTERS.filter((e) => ids.includes(e.id)).flatMap((e) => [...e.values])
