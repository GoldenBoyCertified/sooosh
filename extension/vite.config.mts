// Empaqueta UNA entrada de la extensión como un solo archivo autocontenido (IIFE). `extension/scripts/build.mjs` lo llama una vez por entrada.
// Sin importar `vite` (pnpm no lo expone en la raíz): basta con exportar el objeto de configuración.
import path from "node:path"

const here = import.meta.dirname
const entry = process.env.EXT_ENTRY ?? "content"

const config = {
  root: here,
  logLevel: "warn",
  // `__TEST__`: la versión de pruebas deja a Playwright disparar lo del botón y abre el Shadow DOM para leerlo. La versión real no.
  define: { __TEST__: JSON.stringify(process.env.EXT_TEST === "1") },
  build: {
    outDir: path.join(here, process.env.EXT_OUT ?? "dist"),
    emptyOutDir: false,
    minify: false,
    sourcemap: false,
    target: "es2022",
    lib: { entry: path.join(here, "src", `${entry}.ts`), formats: ["iife"], name: `sooosh_${entry}`, fileName: () => `${entry}.js` },
  },
}

export default config
