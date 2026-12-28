/** Lo del directorio de empresas que también usa el navegador (sin base de datos). */
export type DirectoryEntry = { id: string; name: string; country: string | null; /** su página de empleo; null si aún no la hallamos */ careersUrl: string | null }

/** Las ofertas de una empresa en LinkedIn (búsqueda por su nombre): el atajo cuando no hallamos su página de empleo. */
export const linkedinJobsUrl = (name: string) => `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(name)}`
