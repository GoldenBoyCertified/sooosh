"use client"

import { ChevronDownIcon, DownloadIcon } from "@/components/icons"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"
import { ATS_FORMAT_OPTIONS, type AtsFormat } from "@/lib/ats/files"

/**
 * Botón de descargar con un chevron pegado (Juan, 30-nov-2026, en lugar de un desplegable dentro de la tarjeta): el botón principal descarga el archivo elegido («Descargar PDF») y el chevron abre un
 * menú para elegir el tipo (PDF o Word). Elegir NO descarga: solo cambia el archivo que se descargará y que muestra la tarjeta. Son el `Button` y el `DropdownMenu` de shadcn, unidos en una sola píldora
 * (el botón principal pierde el borde derecho redondo y el chevron el izquierdo). SIN línea entre ambos (Juan, 30-nov-2026): los dos pierden también el borde pegado; el `Button` tiene un borde transparente de
 * 1 px con el fondo recortado al relleno, y dos botones juntos dejaban pasar el fondo de la página como una raya oscura.
 */
export function DownloadButton<F extends string = AtsFormat>({ format, label, onFormatChange, onDownload, downloading = false, disabled = false, options }: { format: F; /** los tipos que ofrece el chevron (por defecto PDF y Word) */ options?: readonly { value: F; label: string }[]; /** «PDF» o «Word» */ label: string; onFormatChange: (format: F) => void; onDownload: () => void; downloading?: boolean; /** sin archivo que descargar (p. ej. la vista previa con el CV de ejemplo) */ disabled?: boolean }) {
  return (
    <div className="inline-flex">
      <Button className="rounded-r-none border-r-0" disabled={downloading || disabled} onClick={onDownload}>
        {downloading ? <Spinner data-icon="inline-start" /> : <DownloadIcon data-icon="inline-start" aria-hidden />}
        Descargar {label}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button aria-label="Elegir el tipo de archivo a descargar" className="rounded-l-none border-l-0 px-2.5" disabled={downloading} />}>
          <ChevronDownIcon aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-auto">
          <DropdownMenuRadioGroup value={format} onValueChange={(v) => onFormatChange(v as F)}>
            {((options ?? ATS_FORMAT_OPTIONS) as readonly { value: F; label: string }[]).map((o) => (
              <DropdownMenuRadioItem key={o.value} value={o.value}>
                {o.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
