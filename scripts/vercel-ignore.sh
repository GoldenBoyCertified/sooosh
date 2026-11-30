#!/bin/sh
# «Ignored Build Step» de Vercel (vercel.json). Salida 1 = construir y publicar; salida 0 = saltar.
# Cada despliegue guardado ocupa «Function Storage» (10 GB en el plan gratis): solo se publica
# cuando el TÍTULO del último commit enviado lleva [publicar].

# Sin mensaje de commit (despliegue manual sin Git): se construye.
[ -z "$VERCEL_GIT_COMMIT_MESSAGE" ] && exit 1

if printf '%s\n' "$VERCEL_GIT_COMMIT_MESSAGE" | head -n 1 | grep -qF '[publicar]'; then
  exit 1
fi

echo "El título del commit no lleva [publicar]: no se despliega."
exit 0
