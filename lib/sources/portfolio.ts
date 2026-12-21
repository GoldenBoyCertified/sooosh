/**
 * Ampliar la lista de nombres desde las páginas de portafolio de aceleradoras y fondos: los enlaces externos de esas páginas son los sitios de sus empresas.
 * Se descartan redes sociales, tiendas de apps, prensa y servicios; lo que queda entra como candidata (con dominio) y se verifica por su página de empleo.
 */
const NOT_A_COMPANY = /(^|\.)(linkedin|twitter|x|facebook|instagram|youtube|tiktok|medium|substack|github|google|goo|apple|whatsapp|wa|t|telegram|bit|typeform|notion|airtable|calendly|wordpress|wp|wix|squarespace|webflow|hubspot|mailchimp|cloudflare|gstatic|googleapis|gmpg|schema|w3|vimeo|spotify|zoom|eventbrite|luma|forbes|bloomberg|techcrunch|larepublica|portafolio|eltiempo|semana|enter|crunchbase|angel|angellist|wellfound|greenhouse|lever|ashbyhq|workable|carta|webtoffee)\.[a-z.]{2,}$/i
const ASSET = /\.(png|jpe?g|svg|gif|webp|css|js|pdf|ico|woff2?|mp4)([?#]|$)/i

export function portfolioDomains(html: string, base: URL): { name: string; domain: string }[] {
  const own = base.hostname.split(".").slice(-2).join(".")
  const out = new Map<string, string>()
  for (const m of html.matchAll(/<a\b[^>]*href\s*=\s*["'](https?:\/\/[^"'<>\s]+)["']/gi)) {
    let u: URL
    try {
      u = new URL(m[1])
    } catch {
      continue
    }
    const host = u.hostname.toLowerCase().replace(/^www\./, "")
    if (host.endsWith(own) || NOT_A_COMPANY.test(host) || ASSET.test(u.pathname)) continue
    const label = host.split(".")[0]
    if (label.length >= 3) out.set(host, label.charAt(0).toUpperCase() + label.slice(1))
  }
  return [...out].map(([domain, name]) => ({ name, domain }))
}
