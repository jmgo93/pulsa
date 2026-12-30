#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=20?0:1)'; then
  echo "Falta Node.js 20 o superior. Descarga la versión LTS en https://nodejs.org y vuelve a abrir este archivo."
  exit 1
fi
exec node programa/servidor.mjs
