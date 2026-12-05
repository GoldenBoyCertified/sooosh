import { cvSchema } from "@/lib/schemas/cv"
import { spanishFormError } from "./form-errors"

/**
 * Qué impide guardar «Your resume» (Juan, 5-dic-2026): la lista de problemas con su sección, su campo y el motivo, en español, para decirlo en la pantalla en vez de un genérico «revisa los campos».
 * Usa el mismo esquema y los mismos mensajes que el formulario, así lo que se lista es lo que de verdad rechaza el guardado.
 */
export type ProfileIssue = { path: string; label: string; message: string }

const SECTIONS: Record<string, string> = {
  header: "Datos personales", summary: "Resumen", summaryGroups: "Resumen", summaryActive: "Resumen", summaryGroupNames: "Resumen", experience: "Experiencia", education: "Educación", skills: "Habilidades",
  languages: "Idiomas", projects: "Proyectos", certifications: "Certificaciones", volunteering: "Voluntariado", awards: "Premios", publications: "Publicaciones", availability: "Disponibilidad", sectionOrder: "Orden de secciones",
}
const FIELDS: Record<string, string> = {
  fullName: "Nombre", headline: "Título profesional", taglines: "Titulares", taglineGroups: "Titulares", taglineGroupNames: "Titulares", email: "Correo", phone: "Teléfono", location: "Ubicación", links: "Enlaces",
  company: "Empresa", role: "Cargo", startDate: "Inicio", endDate: "Fin", description: "Descripción", bullets: "Logros", groupName: "Empresa global", groupDescription: "Descripción del grupo", groupId: "Grupo",
  institution: "Institución", degree: "Título", field: "Campo de estudio", details: "Detalles", category: "Categoría", items: "Habilidades", name: "Nombre", level: "Nivel", url: "Enlace", label: "Etiqueta",
  technologies: "Tecnologías", issuer: "Emisor", date: "Fecha", organization: "Organización", publisher: "Medio", title: "Título",
  start: "Inicio", modality: "Modalidad", schedule: "Horario", contract: "Contrato", timezone: "Zona horaria", relocation: "Reubicación", travel: "Viajes", workAuth: "Autorización de trabajo", hidden: "Mostrar en el CV",
}
const NAMED: Record<string, string[]> = { experience: ["company", "role"], education: ["institution"], projects: ["name"], certifications: ["name"], volunteering: ["organization"], awards: ["name"], publications: ["title"], skills: ["category"], languages: ["name"] }
const isIndex = (p: string) => /^\d+$/.test(p)

export function profileIssues(values: unknown): ProfileIssue[] {
  const r = cvSchema.safeParse(values, { error: spanishFormError })
  if (r.success) return []
  const root = (values ?? {}) as Record<string, unknown>
  return r.error.issues.map((i) => {
    const parts = i.path.map(String)
    let label = SECTIONS[parts[0]] ?? parts[0] ?? "Perfil"
    let rest = parts.slice(1)
    if (rest[0] !== undefined && isIndex(rest[0])) {
      const idx = Number(rest[0])
      const item = (root[parts[0]] as Record<string, unknown>[] | undefined)?.[idx]
      const name = NAMED[parts[0]]?.map((k) => item?.[k]).find((x): x is string => typeof x === "string" && !!x.trim())
      label += ` ${idx + 1}${name ? ` (${name})` : ""}`
      rest = rest.slice(1)
    }
    const field = rest.find((p) => !isIndex(p))
    return { path: parts.join("."), label: field ? `${label} · ${FIELDS[field] ?? field}` : label, message: i.message }
  })
}
