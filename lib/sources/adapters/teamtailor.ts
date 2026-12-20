import type { WorkMode } from "@/lib/jobs/draft"
import { htmlToLines } from "../text"
import { SOURCE_HEADERS, type ExternalJob, type FetchResult, withRetry } from "../types"

/** Teamtailor: `{empresa}.teamtailor.com/jobs.rss` (el canal público que cada empresa publica, sin clave). */
const unescape = (s: string) =>
  s.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, "$1").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&apos;", "'").replaceAll("&amp;", "&")
const tag = (xml: string, name: string) => unescape(xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`))?.[1]?.trim() ?? "")
const MODE: Record<string, WorkMode> = { fully: "remoto", hybrid: "hibrido", none: "presencial" }

export function mapTeamtailorFeed(xml: string, account: string, company?: string): ExternalJob[] {
  const channel = tag(xml.split("<item>")[0], "title")
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].flatMap(([, item]) => {
    const title = tag(item, "title")
    const url = tag(item, "link")
    if (!title || !url.startsWith("https://")) return []
    const places = [...item.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/g)].map(([, l]) => ({ city: tag(l, "tt:city"), country: tag(l, "tt:country") }))
    const countries = [...new Set(places.map((p) => p.country).filter(Boolean))]
    const mode = MODE[tag(item, "remoteStatus")]
    const date = Date.parse(tag(item, "pubDate"))
    return [
      {
        sourceKey: `teamtailor:${account}`,
        sourceName: "teamtailor",
        externalId: tag(item, "guid") || url,
        url,
        applyUrl: url,
        title,
        company: company ?? (channel || account),
        locationText: [...new Set(places.map((p) => [p.city, p.country].filter(Boolean).join(", ")).filter(Boolean))].join("; ") || undefined,
        countries: countries.length ? countries : undefined,
        workMode: mode,
        remote: mode === "remoto",
        department: tag(item, "tt:department") || undefined,
        postedAt: Number.isNaN(date) ? undefined : new Date(date).toISOString(),
        description: htmlToLines(tag(item, "description")).join("\n"),
      },
    ]
  })
}

export async function fetchTeamtailor(account: string, company?: string, opts: { fetchImpl?: typeof fetch; signal?: AbortSignal } = {}): Promise<FetchResult> {
  const res = await withRetry(opts.fetchImpl ?? fetch)(`https://${account}.teamtailor.com/jobs.rss`, { headers: { ...SOURCE_HEADERS, Accept: "application/rss+xml" }, signal: opts.signal ?? AbortSignal.timeout(30_000) })
  if (res.status === 404) throw new Error(`No existe el tablero «${account}» en Teamtailor`)
  if (!res.ok) throw new Error(`Teamtailor respondió ${res.status}`)
  return { jobs: mapTeamtailorFeed(await res.text(), account, company), complete: true }
}
