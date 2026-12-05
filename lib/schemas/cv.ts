import { z } from "zod"

/** Largo máximo de una descripción del resumen (Juan, 4-dic-2026: textos mucho más extensos que 1.200). Cabe de sobra en el tope de tamaño del perfil de la cuenta. */
export const SUMMARY_MAX = 10_000
const text = (max = 500) => z.string().trim().max(max)
/** Fecha tal como aparece en el CV: "2023", "Mar 2021", "03/2021", "Actual"… Texto libre para no deformar lo que dice el original. */
const partialDate = text(40)
/** Enlace tal como aparece ("linkedin.com/in/ana"); no se exige esquema https://. */
const link = text(300)

export const headerSchema = z.object({
  fullName: text(120).min(1, "Requerido"),
  headline: text(160).optional(),
  /** «Titulares»: las frases complementarias del titular («Estrategia de Producto | Design Systems | UX Research»), separadas del título profesional. */
  taglines: z.array(text(80).min(1)).max(8).default([]),
  /** Varios grupos de titulares (hasta 6); `taglines` siempre es una copia del grupo en uso (`taglineActive`), así el CV, el ATS y el PDF lo usan sin saber de grupos. */
  taglineGroups: z.array(z.array(text(80).min(1)).max(8)).max(6).optional(),
  taglineActive: z.number().int().min(0).max(5).optional(),
  /** Nombre de cada grupo (mismo orden que `taglineGroups`); vacío = «Grupo N». */
  taglineGroupNames: z.array(text(40)).max(6).optional(),
  email: text(120).optional(),
  phone: text(40).optional(),
  location: text(120).optional(),
  links: z
    .array(z.object({ label: text(60), url: link }))
    .default([]),
})

export const experienceSchema = z.object({
  company: text(120).min(1),
  role: text(120).min(1),
  location: text(120).optional(),
  startDate: partialDate,
  endDate: partialDate.optional(),
  bullets: z.array(text(400).min(1)).default([]),
  /** Descripción de la empresa o del puesto (una línea bajo el cargo en el CV). Cada cargo trae la suya: en un grupo empresarial, la persona puede cambiar de empresa. */
  description: text(1000).optional(),
  /** Nombre de la empresa GLOBAL del grupo (por ejemplo el grupo empresarial al que pertenecen las empresas de sus cargos). Se guarda igual en todos los cargos del grupo; vacío = se muestran las empresas de los cargos. */
  groupName: text(120).optional(),
  /** Descripción del GRUPO de cargos (la empresa que agrupa a las demás): se guarda igual en todos los cargos del grupo. */
  groupDescription: text(1000).optional(),
  /** Identificador de la empresa en «Your resume» (los cargos con el mismo id son de la misma empresa y quedan seguidos). Solo para armar el formulario: el CV y el ATS no lo usan. */
  groupId: text(60).optional(),
})

export const educationSchema = z.object({
  institution: text(160).min(1),
  degree: text(160).optional(),
  field: text(160).optional(),
  startDate: partialDate.optional(),
  endDate: partialDate.optional(),
  details: z.array(text(300).min(1)).default([]),
})

export const skillGroupSchema = z.object({
  category: text(80).optional(),
  items: z.array(text(60).min(1)).min(1),
})

export const languageSchema = z.object({
  name: text(60).min(1),
  level: text(60).optional(), // p. ej. "Nativo", "C1", "Intermedio"
})

export const projectSchema = z.object({
  name: text(120).min(1),
  description: text(600).optional(),
  url: link.optional(),
  technologies: z.array(text(60).min(1)).default([]),
  bullets: z.array(text(400).min(1)).default([]),
})

/** Certificaciones y cursos: nombre, entidad, fecha y enlace de la credencial. */
export const certificationSchema = z.object({
  name: text(200).min(1),
  issuer: text(160).optional(),
  date: partialDate.optional(),
  url: link.optional(),
})

/** Voluntariado: organización, rol y fechas, con viñetas opcionales. */
export const volunteeringSchema = z.object({
  organization: text(160).min(1),
  role: text(120).optional(),
  startDate: partialDate.optional(),
  endDate: partialDate.optional(),
  bullets: z.array(text(400).min(1)).default([]),
})

/** Premios y reconocimientos. */
export const awardSchema = z.object({
  name: text(200).min(1),
  issuer: text(160).optional(),
  date: partialDate.optional(),
  description: text(400).optional(),
})

/** Publicaciones y charlas. */
export const publicationSchema = z.object({
  title: text(200).min(1),
  publisher: text(160).optional(),
  date: partialDate.optional(),
  url: link.optional(),
})

/**
 * Disponibilidad (Juan, 5-dic-2026): cuándo puede empezar, cómo (modalidad y horario) y bajo qué tipo de contrato. Todo es opcional y se imprime SOLO lo que la persona eligió; nada se completa solo.
 * Los valores son claves fijas (no texto libre) para que el CV las escriba en el idioma del documento.
 */
export const AVAILABILITY_START = ["immediate", "two_weeks", "one_month", "date"] as const
export const AVAILABILITY_MODALITY = ["remote", "hybrid", "onsite"] as const
export const AVAILABILITY_SCHEDULE = ["full_time", "part_time", "flexible"] as const
export const AVAILABILITY_CONTRACT = ["employee", "fixed_term", "freelance", "contractor", "internship"] as const
export const availabilitySchema = z.object({
  start: z.enum(AVAILABILITY_START).optional(),
  /** solo cuando `start` es «date»: «MM/AAAA» */
  startDate: partialDate.optional(),
  modality: z.array(z.enum(AVAILABILITY_MODALITY)).default([]),
  schedule: z.array(z.enum(AVAILABILITY_SCHEDULE)).default([]),
  contract: z.array(z.enum(AVAILABILITY_CONTRACT)).default([]),
  timezone: text(40).optional(),
  relocation: z.boolean().optional(),
  travel: z.boolean().optional(),
  workAuth: text(160).optional(),
  /** «Ocultar por un momento» (Juan, 5-dic-2026): no se imprime en el CV, pero lo elegido se conserva. */
  hidden: z.boolean().optional(),
})

export const SECTION_KEYS = ["summary", "experience", "education", "certifications", "skills", "languages", "projects", "volunteering", "awards", "publications"] as const
export type SectionKey = (typeof SECTION_KEYS)[number]

export const cvSchema = z.object({
  header: headerSchema,
  summary: text(SUMMARY_MAX).optional(),
  /** Varias descripciones del resumen (hasta 6); `summary` siempre es una copia de la que está en uso (`summaryActive`). Mismo patrón que los grupos de titulares. */
  summaryGroups: z.array(text(SUMMARY_MAX)).max(6).optional(),
  summaryActive: z.number().int().min(0).max(5).optional(),
  summaryGroupNames: z.array(text(40)).max(6).optional(),
  experience: z.array(experienceSchema).default([]),
  education: z.array(educationSchema).default([]),
  skills: z.array(skillGroupSchema).default([]),
  languages: z.array(languageSchema).default([]),
  projects: z.array(projectSchema).default([]),
  certifications: z.array(certificationSchema).default([]),
  volunteering: z.array(volunteeringSchema).default([]),
  awards: z.array(awardSchema).default([]),
  publications: z.array(publicationSchema).default([]),
  /** Sección «Disponibilidad»: va justo después del resumen en el CV ATS. */
  availability: availabilitySchema.optional(),
  /** Orden en que se muestran las secciones; si falta, el estándar (resumen, experiencia, educación, habilidades, idiomas, proyectos). */
  sectionOrder: z.array(z.enum(SECTION_KEYS)).optional(),
})

export type CV = z.infer<typeof cvSchema>
export type CVHeader = z.infer<typeof headerSchema>
export type CVExperience = z.infer<typeof experienceSchema>
export type CVEducation = z.infer<typeof educationSchema>
export type CVSkillGroup = z.infer<typeof skillGroupSchema>
export type CVLanguage = z.infer<typeof languageSchema>
export type CVProject = z.infer<typeof projectSchema>
export type CVCertification = z.infer<typeof certificationSchema>
export type CVAvailability = z.infer<typeof availabilitySchema>
export type CVVolunteering = z.infer<typeof volunteeringSchema>
export type CVAward = z.infer<typeof awardSchema>
export type CVPublication = z.infer<typeof publicationSchema>
