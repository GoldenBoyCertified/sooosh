#!/usr/bin/env bash
# «pnpm check:build»: compila (next build) en una COPIA del proyecto fuera de esta carpeta, para que la compilación no escriba cientos de MB de archivos dentro del proyecto mientras `pnpm dev` los vigila
# (3-dic-2026: el servidor de desarrollo de Juan dejaba de reflejar los cambios tras las compilaciones que corría Claude). `node_modules` se clona con `cp -c` (copia por clonación de APFS: instantánea y sin
# ocupar espacio extra) y solo se vuelve a clonar si cambia `pnpm-lock.yaml`. No toca nada de este proyecto.
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DST="${CHECK_BUILD_DIR:-/private/tmp/cv-tailor-check}"
mkdir -p "$DST"
rsync -a --delete --exclude node_modules --exclude .next --exclude .git --exclude data --exclude tsconfig.tsbuildinfo "$SRC/" "$DST/"
if [ ! -d "$DST/node_modules" ] || ! cmp -s "$SRC/pnpm-lock.yaml" "$DST/.lock-copy"; then
  rm -rf "$DST/node_modules"
  cp -c -R "$SRC/node_modules" "$DST/node_modules"
  cp "$SRC/pnpm-lock.yaml" "$DST/.lock-copy"
fi
cd "$DST"
exec pnpm exec next build
