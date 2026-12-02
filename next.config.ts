import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Las comprobaciones de «pnpm check:build» salen a OTRA carpeta: así no tocan los archivos del servidor de desarrollo de Juan (`next dev` y `next build` comparten `.next`; la guía de Next recomienda un `distDir` aparte para una compilación aislada). Vercel no define esta variable y sigue usando `.next`.
  distDir: process.env.CHECK_BUILD ? ".next-check" : ".next",
  /* config options here */
  cacheComponents: true,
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
