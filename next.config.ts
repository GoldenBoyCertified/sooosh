import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Versión de esta construcción (el commit del despliegue): la app abierta la compara con la publicada y avisa si hay una nueva (`components/pwa/update-toast.tsx`).
  env: { NEXT_PUBLIC_BUILD_ID: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
  // Sin el indicador circular "N" de `next dev` (los errores de compilación y de ejecución se siguen mostrando).
  devIndicators: false,
  // Librerías con workers/WASM/fuentes propias: que Node las cargue tal cual, sin empaquetarlas.
  serverExternalPackages: ["tesseract.js", "officeparser", "mammoth", "unpdf", "@napi-rs/canvas", "postgres", "@llamaindex/liteparse"],
  // OCRia-nano-1: el binario nativo y la librería de PDF no se ven con el análisis estático (se cargan por nombre en tiempo de ejecución): se incluyen a mano en la ruta que lee el CV.
  // Se listan una a una las piezas: del paquete principal solo `package.json` y `dist` (sus binarios Linux son una copia; lo incluido aquí no pasa por las exclusiones de abajo).
  outputFileTracingIncludes: {
    "/api/cv/parse": [
      "./node_modules/.pnpm/@llamaindex+liteparse@*/node_modules/@llamaindex/liteparse/package.json",
      "./node_modules/.pnpm/@llamaindex+liteparse@*/node_modules/@llamaindex/liteparse/dist/**/*",
      "./node_modules/.pnpm/@llamaindex+liteparse@*/node_modules/@llamaindex/liteparse-*",
      "./node_modules/.pnpm/@llamaindex+liteparse-*/node_modules/@llamaindex/**/*",
    ],
  },
  // Peso de las funciones en Vercel (límite de «Function Storage» del plan gratis, 30-nov-2026): se dejan fuera archivos que el servidor no usa.
  // 1) las versiones para navegador de officeparser; 2) la copia del binario Linux que trae el paquete principal de LiteParse (se usa la de `@llamaindex/liteparse-linux-x64-gnu`, que se prueba primero);
  // 3) `data/` (CV subidos y cachés locales).
  outputFileTracingExcludes: {
    "/*": [
      "./data/**/*",
      "./node_modules/.pnpm/officeparser@*/node_modules/officeparser/dist/officeparser.browser*",
      "./node_modules/.pnpm/@llamaindex+liteparse@*/node_modules/@llamaindex/liteparse/liteparse.linux-x64-gnu.node",
      "./node_modules/.pnpm/@llamaindex+liteparse@*/node_modules/@llamaindex/liteparse/libpdfium.so",
    ],
  },
  partialPrefetching: true,
  // Sin `form-action`: el formulario de entrada redirige a Google y el navegador lo bloquearía. La ubicación la usa el registro.
  // Cabeceras de seguridad en todas las respuestas: nadie puede enmarcar la app (robo de clics), el navegador no adivina tipos y no se filtra la ruta a otros sitios.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
    ]
  },
  // Las rutas `/api/*` pasan por `proxy.ts`, que guarda en memoria el cuerpo de la petición (10 MB por defecto): el CV puede pesar hasta 10 MB más la envoltura del formulario.
  experimental: { proxyClientMaxBodySize: "12mb" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
