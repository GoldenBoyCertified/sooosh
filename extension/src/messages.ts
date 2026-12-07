/** Orígenes de la app de Sooosh que pueden entregar el perfil a la extensión («Conectar»). Cualquier otro origen es rechazado. */
export const APP_ORIGINS = ["http://localhost:3000", "https://sooosh.vercel.app"]
/** Clave del almacenamiento de la extensión (chrome.storage.local). */
export const STORE_KEY = "sooosh"
/** Clave de las correcciones recordadas por sitio (chrome.storage.local). «Desconectar y borrar» las elimina junto con el perfil. */
export const CORRECTIONS_KEY = "sooosh_correcciones"
