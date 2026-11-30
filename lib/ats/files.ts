import type { AtsBundle } from "@/lib/ats/client"

export type AtsFormat = "pdf" | "docx"
/** Opciones del desplegable de la tarjeta: el tipo de archivo que se descarga. */
export const ATS_FORMAT_OPTIONS = [
  { value: "pdf", label: "PDF" },
  { value: "docx", label: "Word" },
] as const satisfies readonly { value: AtsFormat; label: string }[]

const pagesText = (n: number) => `${n} ${n === 1 ? "página" : "páginas"}`

/** El archivo generado que la persona eligió descargar: su nombre, la segunda línea de la tarjeta y el archivo. */
export function generatedFile(bundle: Pick<AtsBundle, "pdf" | "docx" | "pages">, format: AtsFormat): { name: string; detail: string; blob: Blob; label: string } {
  return format === "pdf"
    ? { name: bundle.pdf.name, detail: `PDF · ${pagesText(bundle.pages)}`, blob: bundle.pdf.blob, label: "PDF" }
    : { name: bundle.docx.name, detail: "Word · Documento .docx", blob: bundle.docx.blob, label: "Word" }
}
