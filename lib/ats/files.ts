export type AtsFormat = "pdf" | "docx"
/** Opciones del desplegable de la tarjeta: el tipo de archivo que se descarga. */
export const ATS_FORMAT_OPTIONS = [
  { value: "pdf", label: "PDF" },
  { value: "docx", label: "Word" },
] as const satisfies readonly { value: AtsFormat; label: string }[]

const pagesText = (n: number) => `${n} ${n === 1 ? "página" : "páginas"}`

/** Lo que se sabe de los archivos de una versión ATS sin tenerlos: sus nombres y cuántas páginas tiene el PDF (viene de la generación o de la versión guardada). */
export type AtsFilesMeta = { pdfName: string; docxName: string; pages: number }

/** Lo que muestra la tarjeta del archivo que la persona eligió descargar: su nombre, la segunda línea y la etiqueta del botón. */
export function generatedFile(meta: AtsFilesMeta, format: AtsFormat): { name: string; detail: string; label: string } {
  return format === "pdf"
    ? { name: meta.pdfName, detail: `PDF · ${pagesText(meta.pages)}`, label: "PDF" }
    : { name: meta.docxName, detail: "Word · Documento .docx", label: "Word" }
}
