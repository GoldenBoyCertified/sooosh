import { Tile, TILE_TRIGGER } from "@/components/tile"
import { COUNTRIES } from "@/lib/jobs/geo"
import { linkedinJobsUrl, type DirectoryEntry } from "@/lib/sources/directory-shared"

/**
 * Una empresa del directorio (la conocemos pero no leemos su tablero). La tarjeta entera abre su página de empleo; si aún no la hallamos, sus ofertas en LinkedIn.
 * Siempre se abre en otra pestaña: el empleo vive en el sitio de la empresa.
 */
export function DirectoryTile({ e }: { e: DirectoryEntry }) {
  const href = e.careersUrl ?? linkedinJobsUrl(e.name)
  const country = COUNTRIES.find((c) => c.code === e.country)?.name
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={TILE_TRIGGER} aria-label={`${e.name}: ${e.careersUrl ? "ver su página de empleo" : "ver sus ofertas en LinkedIn"} (se abre en otra pestaña)`}>
      <Tile eyebrow="Directorio" title={e.name} detail={country ?? ""} meta={e.careersUrl ? "Página de empleo de la empresa" : "Sin página propia hallada"} datum={e.careersUrl ? "Ver ofertas ↗" : "Buscar en LinkedIn ↗"} />
    </a>
  )
}
