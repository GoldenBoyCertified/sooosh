import { describe, expect, it } from "vitest"
import { looksPortuguese } from "@/lib/jobs/portuguese"

/** Región e idioma (fase 3, 30-dic-2026): el filtro de portugués no debe tragarse ofertas en español, inglés ni mezcladas (muy comunes en tecnología). */
describe("filtro de portugués", () => {
  const ok = [
    "Desarrollador Backend\nBuscamos un ingeniero con experiencia en Node.js, PostgreSQL y AWS para trabajar en nuestro equipo de pagos. Ofrecemos trabajo remoto, seguro médico y bonos.",
    "Product Designer\nWe are looking for a designer with 3+ years of experience in Figma, design systems and user research. Remote within LATAM.",
    "Analista de Datos\nRequisitos: SQL, Power BI, Python. Responsabilidades: construir tableros, analizar información y presentar resultados a las áreas de negocio. Modalidad híbrida en Bogotá.",
    "Líder de Producto\nLideras el roadmap del producto, defines métricas con data y trabajas con diseño e ingeniería. Experiencia en fintech. Sueldo competitivo en pesos chilenos.",
    "QA Automation\nDiseñar y mantener pruebas automatizadas con Cypress y Playwright; participar en ceremonias Scrum; reportar defectos en Jira.",
  ]
  const pt = [
    "Desenvolvedor Backend\nProcuramos um profissional com experiência em Node.js e PostgreSQL para atuar no nosso time de pagamentos. Oferecemos plano de saúde, vale-refeição e trabalho remoto. Você não precisa de experiência em gestão; conhecimentos em integração, automação e soluções são um diferencial. Nossa equipe valoriza a colaboração e a atenção aos detalhes.",
    "Analista de Dados\nRequisitos: conhecimento em SQL e Power BI. Você será responsável por construir dashboards e apresentar resultados para as áreas de negócio. Também será responsável pela organização das informações, criação de relatórios e comunicação com a gestão. Não é necessária experiência anterior; nossa empresa oferece formação.",
  ]
  it.each(ok)("español o inglés pasa: %s", (t) => expect(looksPortuguese(t)).toBe(false))
  it.each(pt)("portugués se descarta: %s", (t) => expect(looksPortuguese(t)).toBe(true))
})
