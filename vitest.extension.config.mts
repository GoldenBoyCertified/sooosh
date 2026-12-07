import { defineConfig } from "vitest/config"

// Pruebas con Chromium real de la extensión de formularios (Fase 2). Aparte de `pnpm test` para que la suite principal no dependa de un navegador:
//   pnpm test:extension              fixtures locales
//   REALES=1 pnpm test:extension     además, formularios reales de Greenhouse, Lever y Ashby (con red; nada se envía)
export default defineConfig({
  test: { include: ["extension/e2e/**/*.e2e.ts"], testTimeout: 180_000, hookTimeout: 180_000, fileParallelism: false, environment: "node" },
})
