import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Sooosh",
    description: "Encuentra ofertas de tecnología y diseño y adapta tu CV a cada una.",
    lang: "es",
    scope: "/",
    categories: ["productivity", "business"],
    shortcuts: [
      { name: "Guardados", short_name: "Guardados", url: "/ofertas?tab=guardados", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Avisos", short_name: "Avisos", url: "/ofertas?tab=avisos", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
    short_name: "Sooosh",
    // La app instalada abre en Ofertas (con la barra inferior), no en la pantalla de subir el CV (Juan, 22-dic-2026). `id` sigue siendo "/" para no cambiar la identidad de la app ya instalada.
    start_url: "/ofertas",
    display: "standalone",
    // Android: la app aparece en el menú «Compartir» y recibe el enlace (iOS no lo permite; allí se usa el Atajo). `/guardar` ya lee `url`, `texto` y `text`.
    share_target: { action: "/guardar", method: "GET", params: { title: "titulo", text: "texto", url: "url" } },
    background_color: "#0a0a0a",
    theme_color: "#0a0a0a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }
}
