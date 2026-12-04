import { cvSchema, type CV } from "@/lib/schemas/cv"

/** Nombre del archivo: el nombre de la persona sin signos raros. */
export const cvJsonName = (cv: Partial<CV>) => `${(cv.header?.fullName ?? "cv").trim().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "cv"}.json`

/** El CV en nuestro formato (el mismo que entiende «Importar JSON»), listo para descargar. */
export function cvJsonBlob(cv: unknown): { blob: Blob; name: string } {
  const parsed = cvSchema.safeParse(cv)
  const data = parsed.success ? parsed.data : cv
  return { blob: new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), name: cvJsonName(parsed.success ? parsed.data : (cv as Partial<CV>)) }
}
