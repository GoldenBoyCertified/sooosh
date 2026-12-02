import { cvSchema } from "@/lib/schemas/cv"

/** CV de ejemplo (persona ficticia) para la vista previa del diseño cuando la persona aún no tiene un CV. */
export const SAMPLE_CV = cvSchema.parse({
  header: { fullName: "Ana Pérez Rojas", headline: "Analista de datos", email: "ana.perez@ejemplo.com", phone: "+57 300 000 0000", location: "Bogotá, Colombia", links: [{ label: "LinkedIn", url: "linkedin.com/in/ana-perez-ejemplo" }] },
  summary: "Analista de datos con 6 años de experiencia construyendo reportes y tableros de ventas con SQL, Excel y Power BI. Trabaja con equipos comerciales para convertir datos en decisiones.",
  experience: [
    {
      company: "Globex Colombia",
      role: "Analista de Datos Senior",
      location: "Bogotá",
      startDate: "2021-03",
      bullets: ["Construí tableros de ventas en Power BI para la dirección comercial.", "Reduje en 30 % el tiempo de preparación de los reportes semanales.", "Coordiné a 3 analistas en la migración de los informes a una sola fuente de datos."],
    },
    {
      company: "Initech",
      role: "Analista de Datos",
      location: "Medellín",
      startDate: "2018-01",
      endDate: "2020-12",
      bullets: ["Automaticé reportes mensuales con SQL y Excel.", "Documenté las definiciones de los indicadores para el equipo comercial."],
    },
  ],
  education: [{ institution: "Universidad Nacional de Colombia", degree: "Profesional en Estadística", startDate: "2013", endDate: "2017", details: [] }],
  skills: [{ category: "Herramientas", items: ["SQL", "Excel", "Power BI", "Python"] }, { category: "Idiomas", items: ["Español nativo", "Inglés B2"] }],
  languages: [],
})
