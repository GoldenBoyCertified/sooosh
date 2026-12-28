"use client"

import { BellIcon, BellRingIcon, FolderIcon } from "@/components/icons"
import { useState } from "react"
import { toast } from "sonner"
import { Tile, TILE_TRIGGER } from "@/components/tile"
import { Button } from "@/components/ui/button"
import { forgetShared } from "@/lib/client/shared-get"
import { COUNTRIES } from "@/lib/jobs/geo"
import { linkedinJobsUrl, type DirectoryEntry } from "@/lib/sources/directory-shared"

/**
 * Una empresa del directorio (la conocemos pero no leemos su tablero). La tarjeta entera abre su página de empleo; si aún no la hallamos, sus ofertas en LinkedIn.
 * Siempre se abre en otra pestaña: el empleo vive en el sitio de la empresa. La campana avisa cuando la empresa abra un tablero que sí leemos.
 */
export function DirectoryTile({ e, bell, onBell }: { e: DirectoryEntry; bell: boolean; onBell: (id: string, on: boolean) => void }) {
  const [busy, setBusy] = useState(false)
  const href = e.careersUrl ?? linkedinJobsUrl(e.name)
  const country = COUNTRIES.find((c) => c.code === e.country)?.name
  const toggle = async () => {
    setBusy(true)
    const res = await fetch(`/api/companies?id=${e.id}&kind=directorio`, { method: bell ? "DELETE" : "PUT" }).catch(() => null)
    setBusy(false)
    if (!res?.ok) return toast.error("No pudimos guardar el cambio. Inténtalo de nuevo.")
    forgetShared("/api/sources/directory")
    onBell(e.id, !bell)
    toast.success(bell ? `Dejaste de seguir a ${e.name}.` : `Te avisamos cuando ${e.name} publique ofertas en Sooosh.`)
  }
  return (
    <div className="relative">
      <a href={href} target="_blank" rel="noopener noreferrer" className={TILE_TRIGGER} aria-label={`${e.name}: ${e.careersUrl ? "ver su página de empleo" : "ver sus ofertas en LinkedIn"} (se abre en otra pestaña)`}>
        <Tile
          glyph={FolderIcon}
          eyebrow="Directorio"
          title={e.name}
          detail={country}
          datum={e.careersUrl ? "Ver ofertas ↗" : "Buscar en LinkedIn ↗"}
          meta={e.careersUrl ? undefined : "sin página propia"}
          reserveCorner
        />
      </a>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        disabled={busy}
        aria-pressed={bell}
        aria-label={bell ? `Dejar de seguir a ${e.name}` : `Avisarme cuando ${e.name} publique ofertas`}
        className="absolute top-1 right-1 pointer-coarse:after:absolute pointer-coarse:after:-inset-3"
        onClick={() => void toggle()}
      >
        {bell ? <BellRingIcon /> : <BellIcon />}
      </Button>
    </div>
  )
}
