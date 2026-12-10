/**
 * Formularios dentro de un `iframe` (Fase 6). El permiso `activeTab` solo cubre la página de arriba, no un marco de otro dominio, así que la extensión NO llena
 * dentro de un marco ajeno (decisión con datos: ninguno de los 48 formularios guardados está embebido, y el permiso para marcos de otros sitios obligaría a pedir acceso a todos).
 * Lo que sí hace: detectar que el formulario está dentro de un marco de una plataforma de empleo conocida y ofrecer su dirección, para abrirlo en su propia pestaña (ahí sí funciona).
 */
const ATS_HOSTS = ["greenhouse.io", "lever.co", "ashbyhq.com", "workable.com", "recruitee.com", "smartrecruiters.com", "myworkdayjobs.com", "bamboohr.com", "breezy.hr", "teamtailor.com", "jobvite.com", "icims.com", "personio.de", "personio.com", "gupy.io", "buk.co", "buk.cl"]
const HINT = /apply|application|postul|candidat|vacante|careers?|jobs?|empleo|trabaja|trabalh|talento|vaga/i

export type EmbeddedForm = { href: string; host: string }

const hostMatches = (host: string) => ATS_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))

/** Marcos de la página que parecen un formulario de empleo de otro sitio (solo `http`/`https`). Sin repetidos. */
export function findEmbeddedForms(doc: Document): EmbeddedForm[] {
  const out: EmbeddedForm[] = []
  for (const f of Array.from(doc.querySelectorAll("iframe"))) {
    const src = f.getAttribute("src") ?? ""
    let url: URL
    try {
      url = new URL(src, doc.location?.href ?? "https://invalid.example/")
    } catch {
      continue
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") continue
    if (doc.location && url.origin === doc.location.origin) continue
    const known = hostMatches(url.hostname)
    if (!known && !HINT.test(`${url.pathname} ${f.getAttribute("title") ?? ""} ${f.id}`)) continue
    if (!out.some((o) => o.href === url.href)) out.push({ href: url.href, host: url.hostname })
  }
  return out
}
