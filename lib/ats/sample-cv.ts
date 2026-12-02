import { cvSchema } from "@/lib/schemas/cv"

/**
 * CV de ejemplo (persona y empresas FICTICIAS) para la vista previa del diseño cuando la persona aún no tiene un CV. Está en inglés y es de una diseñadora de producto senior porque es el perfil que más se
 * envía a empresas grandes de tecnología (Apple, Uber, Microsoft y similares) y, a propósito, es LARGO (unas tres hojas con el diseño por defecto): así se ve cómo se comportan los diseños con muchas secciones y mucho
 * contenido. Estructura habitual de esos CV (guías de Kickresume, Enhancv, Jobscan, ADPList y publicaciones de gerentes de contratación en LinkedIn, 2-dic-2026): titular y portafolio arriba, resumen corto, experiencia
 * en orden inverso con viñetas que abren con un verbo y llevan una cifra de resultado, proyectos destacados, habilidades por grupos, formación, certificaciones, premios, charlas/publicaciones, voluntariado e idiomas.
 * Las cifras son inventadas y solo sirven para llenar la hoja: este CV nunca se descarga (la descarga exige el CV real de la persona).
 */
export const SAMPLE_CV = cvSchema.parse({
  header: {
    fullName: "Jordan Ellis",
    headline: "Senior Product Designer",
    taglines: ["Product Strategy", "Design Systems", "UX Research", "Prototyping"],
    email: "jordan.ellis@example.com",
    phone: "+1 415 555 0142",
    location: "San Francisco, CA",
    links: [
      { label: "Portfolio", url: "jordanellis.design" },
      { label: "LinkedIn", url: "linkedin.com/in/jordan-ellis-design" },
      { label: "Dribbble", url: "dribbble.com/jordanellis" },
    ],
  },
  summary:
    "Senior Product Designer with 9+ years of experience shaping consumer and enterprise products used by millions of people across mobility, fintech, health and cloud platforms. Leads work end to end from discovery to launch, partners closely with product and engineering, and builds component libraries that let teams ship faster with a consistent experience. Known for turning ambiguous problems into a clear product strategy and for measuring every decision against user and business outcomes.",
  experience: [
    {
      company: "Harbor Mobility",
      role: "Senior Product Designer",
      location: "San Francisco, CA",
      startDate: "2022-03",
      bullets: [
        "Led the redesign of the rider booking flow used by 12M monthly users, reducing time to book by 31% and lifting trip conversion by 9% across iOS, Android and web.",
        "Defined the product vision for a multi-modal trip planner with a team of 4 designers, 12 engineers and 2 product managers, from discovery research to a phased launch in 7 cities.",
        "Ran 40+ moderated usability sessions and 15 unmoderated tests per year, turning findings into a prioritized roadmap that cut support contacts about fares by 22%.",
        "Built and governed the Harbor design system (320 components, 1,100 variables) adopted by 9 product teams, shortening design-to-development handoff from 5 days to 2.",
        "Partnered with data science to design an experimentation framework; shipped 28 A/B tests in 18 months, 11 of which became permanent product changes.",
        "Introduced accessibility reviews into the release process, bringing core flows to WCAG 2.2 AA and improving screen-reader task success from 64% to 93%.",
      ],
    },
    {
      company: "Harbor Mobility",
      role: "Product Designer",
      location: "San Francisco, CA",
      startDate: "2020-05",
      endDate: "2022-02",
      bullets: [
        "Reworked the driver onboarding experience, cutting the time to start accepting trips from 9 days to 3 and lifting activation by 14%.",
        "Assembled the first component library for the driver app with 3 engineers, later extended into the company-wide Harbor design system.",
        "Interviewed 35 drivers about earnings transparency and shipped an earnings breakdown screen that reduced pay-related support contacts by 19%.",
      ],
    },
    {
      company: "Lumen Health",
      role: "Product Designer",
      location: "Austin, TX",
      startDate: "2017-09",
      endDate: "2020-04",
      bullets: [
        "Designed the patient onboarding and appointment experience for a telehealth app with 2.4M members, increasing completed first visits by 18%.",
        "Created a clinician dashboard that reduced charting time by 14 minutes per shift, validated with 60 nurses and physicians over three research rounds.",
        "Facilitated cross-functional design sprints with clinical, legal and engineering stakeholders to resolve privacy and consent flows under HIPAA constraints.",
        "Established research operations: a participant panel of 800 members, reusable interview guides and a shared insights repository used by 6 teams.",
        "Prototyped voice and chat interactions for a symptom checker, improving completion of the intake questionnaire from 58% to 81%.",
        "Co-led the migration of 140 legacy screens to a unified component library, retiring four inconsistent UI patterns.",
      ],
    },
    {
      company: "Fabrikam Pay",
      role: "UX/UI Designer",
      location: "Chicago, IL",
      startDate: "2015-02",
      endDate: "2017-08",
      bullets: [
        "Redesigned the mobile money-transfer experience for 1.8M customers, cutting drop-off at the verification step by 26%.",
        "Designed an expense-splitting feature that reached 400K active users within six months of launch.",
        "Defined the first mobile pattern library for the company, documenting 60 components with usage guidelines and accessibility notes.",
        "Worked with fraud and compliance teams to design clear error and recovery states, reducing failed-payment support tickets by 17%.",
        "Conducted contextual research with small-business owners in four cities to shape a merchant payments dashboard.",
      ],
    },
    {
      company: "Brightside Studio",
      role: "Interaction Designer",
      location: "Portland, OR",
      startDate: "2014-08",
      endDate: "2015-01",
      bullets: [
        "Delivered websites and mobile apps for 20+ clients in retail, education and nonprofit sectors, from wireframes to high-fidelity prototypes.",
        "Led client workshops and stakeholder interviews, translating business goals into information architecture and user flows.",
        "Introduced a lightweight design QA checklist that reduced visual defects found in production by 35%.",
      ],
    },
  ],
  projects: [
    {
      name: "Harbor Design System",
      description: "A shared component library, token set and documentation site for all Harbor products.",
      url: "harbor.design/system",
      technologies: ["Figma", "Variables", "Storybook", "Tokens Studio"],
      bullets: [
        "Established contribution and governance rules adopted by 9 teams, with a quarterly release cadence and a public changelog.",
        "Reduced duplicated UI work by an estimated 1,400 design hours per year across the organization.",
      ],
    },
    {
      name: "Trip Planner Concept Study",
      description: "A self-initiated study of how people plan trips across several transport modes.",
      url: "jordanellis.design/trips",
      technologies: ["Figma", "Maze", "Notion"],
      bullets: [
        "Interviewed 24 commuters and tested three prototypes; the final concept completed planning tasks 40% faster than the baseline.",
      ],
    },
    {
      name: "Open Accessibility Checklist",
      description: "An open-source checklist for designers to review color, motion, focus and touch targets before handoff.",
      url: "github.com/jordanellis/a11y",
      technologies: ["Figma", "Markdown", "GitHub"],
      bullets: ["Used by 3,000+ designers and translated into five languages by the community."],
    },
  ],
  education: [
    {
      institution: "California College of the Arts",
      degree: "Master of Fine Arts",
      field: "Interaction Design",
      startDate: "2012",
      endDate: "2014",
      details: ["Thesis on adaptive interfaces for older adults; graduated with distinction."],
    },
    {
      institution: "University of Oregon",
      degree: "Bachelor of Arts",
      field: "Visual Communication",
      startDate: "2008",
      endDate: "2012",
      details: [],
    },
  ],
  skills: [
    { category: "Design", items: ["Product strategy", "Interaction design", "Information architecture", "Component libraries", "Prototyping", "Motion graphics", "Accessibility (WCAG 2.2)", "Service blueprints"] },
    { category: "Research", items: ["Usability testing", "User interviews", "Surveys", "Journey mapping", "Diary studies", "Concept testing", "A/B testing", "Research operations"] },
    { category: "Tools", items: ["Figma", "FigJam", "Sketch", "Principle", "Framer", "Maze", "Amplitude", "Jira", "Notion", "HTML/CSS"] },
    { category: "Leadership", items: ["Mentoring", "Critique facilitation", "Stakeholder management", "Roadmapping", "Hiring", "Workshop facilitation"] },
  ],
  certifications: [
    { name: "Certified Usability Analyst (CUA)", issuer: "Human Factors International", date: "2020" },
    { name: "Accessible Design Specialist", issuer: "Deque University", date: "2021" },
    { name: "Product Management Foundations", issuer: "Product School", date: "2022" },
  ],
  awards: [
    { name: "Best Mobile Experience", issuer: "Interaction Design Awards", date: "2023", description: "Recognized for the Harbor rider booking redesign." },
    { name: "Design Excellence Award", issuer: "Lumen Health", date: "2021", description: "Company-wide recognition for the clinician dashboard." },
  ],
  publications: [
    { title: "Designing for Trust in Payments", publisher: "Smashing Magazine", date: "2022", url: "smashingmagazine.com/trust" },
    { title: "Scaling a Design System Across Nine Teams", publisher: "Config Conference (talk)", date: "2023" },
    { title: "Measuring the Impact of Design Decisions", publisher: "UX Collective", date: "2024", url: "uxdesign.cc/impact" },
  ],
  volunteering: [
    {
      organization: "ADPList",
      role: "Design Mentor",
      startDate: "2020",
      bullets: ["Mentored 60+ early-career designers on portfolios, interviews and career growth."],
    },
    {
      organization: "Code for America",
      role: "Volunteer Designer",
      startDate: "2018",
      endDate: "2020",
      bullets: ["Redesigned a benefits-enrollment form used by county offices, reducing incomplete applications by 20%."],
    },
  ],
  languages: [
    { name: "English", level: "Native" },
    { name: "Spanish", level: "Professional working proficiency" },
  ],
  sectionOrder: ["summary", "experience", "projects", "skills", "education", "certifications", "awards", "publications", "volunteering", "languages"],
})
