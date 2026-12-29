/**
 * Banco de publicaciones de LinkedIn con la respuesta correcta por campo (28-dic-2026). Son textos SINTÉTICOS (sin personas ni empresas reales) que imitan los estilos reales que hemos visto:
 * cargo en su propia línea entre adornos, «Buscamos X», negritas Unicode, viñetas de emoji, guiones pegados, inglés, sueldo, correo de contacto, hashtags. Cuando una publicación real falle,
 * se agrega aquí su versión anónima con la respuesta correcta: así el lector nunca vuelve a fallar dos veces igual.
 */
export type PostGold = {
  name: string
  text: string
  title: string
  company?: string
  country?: string
  workMode?: string
  salaryMin?: number
  yearsMin?: number
  /** al menos tantos requisitos */
  requirements: number
  contact?: string
}

export const POSTS: PostGold[] = [
  {
    name: "cargo entre adornos tras un saludo",
    text: "Red, excelente tarde 🎅\nEstamos en búsqueda de la siguiente vacante:\n\n🎅 🌲 ✨ ☃ DISEÑADOR UX/UI ☃ ✨ 🌲 🎅\n\nObjetivo de puesto:\nLiderar la estrategia de experiencia de usuario de los productos digitales.\n\nRequisitos\n-Experiencia de 5 años en experiencia de usuario\n-Conocimiento de UX UI\n-Metodologías y herramientas: Design Thinking, User Research\n\nModalidad: presencial en Monterrey, México",
    title: "Diseñador UX/UI", country: "MX", workMode: "presencial", yearsMin: 5, requirements: 3,
  },
  {
    name: "talento + negritas Unicode + viñetas de emoji",
    text: "¡Hola, red! Estoy en búsqueda de talento UX/UI DESIGNER 💻 para laborar en 𝗖𝗶𝘂𝗱𝗮𝗱 𝗱𝗲 𝗠𝗲́𝘅𝗶𝗰𝗼. 🎄\n\n¿Qué buscamos en ti?\n✔ Mínimo 3 años de experiencia en UX/UI Design.\n✔ Dominio de Figma y FigJam para diseño y prototipado.\n✔ Conocimientos en accesibilidad (WCAG AA)\n\nOfrecemos:\n💰 Sueldo base\n📍 Modalidad: 100% presencial\n\nEnvíame tu CV a talento.demo@example.com",
    title: "UX/UI Designer", country: "MX", workMode: "presencial", yearsMin: 3, requirements: 3, contact: "talento.demo@example.com",
  },
  {
    name: "Buscamos X para empresa",
    text: "¡Buscamos Analista de Datos para Acme Analytics!\nEn Acme Analytics estamos buscando un/a profesional de datos para el equipo de producto.\n\nRequisitos:\n• 2+ años de experiencia con SQL\n• Power BI o Tableau\n• Inglés intermedio\n\nQué harás:\n• Construir tableros\n• Medir el impacto de las funcionalidades\n\nTrabajo remoto desde Colombia. Salario: $6.000.000 COP al mes.",
    title: "Analista de Datos", company: "Acme Analytics", country: "CO", workMode: "remoto", salaryMin: 6000000, yearsMin: 2, requirements: 3,
  },
  {
    name: "inglés, remoto, hashtags",
    text: "We're hiring a Senior Frontend Engineer at Globex! 🚀\n\nAbout the role\nYou will build our design system and ship accessible web apps with React and TypeScript.\n\nRequirements\n- 5+ years of experience with React\n- Strong TypeScript\n- Experience with design systems\n\nNice to have\n- GraphQL\n\nFully remote, open to candidates in LATAM. Salary: USD 4,000 - 5,500 per month.\n\n#hiring #react #remotework",
    title: "Senior Frontend Engineer", workMode: "remoto", salaryMin: 4000, yearsMin: 5, requirements: 3,
  },
  {
    name: "vacante con campo «Vacante:»",
    text: "📣 NUEVA OPORTUNIDAD\n\nVacante: Desarrollador Backend Python\nUbicación: Bogotá, Colombia (híbrido)\n\nRequisitos\n- 3 años con Python y Django\n- Bases de datos relacionales\n- Docker\n\nBeneficios\n- Seguro médico\n- Bono anual\n\nPostúlate escribiéndome por mensaje directo.",
    title: "Desarrollador Backend Python", country: "CO", workMode: "hibrido", yearsMin: 3, requirements: 3,
  },
  {
    name: "viñetas con guion pegado y deseables marcados",
    text: "hola, estoy buscando un diseñador de producto part time\nel proyecto es una app de bienestar, así que el perfil es:\n\nPerfil\n-conocimientos de prototipado y figma\n-(plus) interés en psicología\n-(plus) saber motion\n\nescríbeme por dm",
    title: "Diseñador de producto part time", requirements: 1,
  },
  {
    name: "empresa global con la descripción primero",
    text: "¿Te apasiona la ingeniería de datos? 🚀\n\n💼 Data Engineer Senior (100% Remoto - Chile)\n\nInitech es una consultora de tecnología con más de 500 profesionales en la región.\n\n¿Qué necesitas para sumar al equipo?\n- +4 años de experiencia en pipelines con Airflow y Spark\n- Dominio de SQL y Python\n- Inglés conversacional\n\nEscríbenos a rrhh.demo@example.com\n\n#DataEngineering #TrabajoRemoto",
    title: "Data Engineer Senior (100% Remoto - Chile)", country: "CL", workMode: "remoto", yearsMin: 4, requirements: 3, contact: "rrhh.demo@example.com",
  },
  {
    name: "funciones y requisitos con títulos en emoji",
    text: "🚨 Estamos contratando QA Automation Engineer 🚨\n\n🔹 Funciones:\n▪️ Diseñar pruebas automatizadas\n▪️ Integrar pruebas en CI/CD\n\n🔹 Requisitos:\n▪️ 2 años de experiencia en Cypress o Playwright\n▪️ Conocimiento de APIs REST\n\nModalidad híbrida en Lima, Perú.",
    title: "QA Automation Engineer", country: "PE", workMode: "hibrido", yearsMin: 2, requirements: 2,
  },
  {
    name: "sin cargo claro: nunca un saludo",
    text: "Buenas tardes red 👋\nEstamos buscando talento para el equipo comercial de la zona norte, escríbanme.",
    title: "Vacante de LinkedIn", requirements: 0,
  },
  {
    name: "no es una vacante",
    text: "Celebramos cinco años de nuestra comunidad. Gracias a todos los que nos acompañan 🎉",
    title: "", requirements: 0,
  },
]
