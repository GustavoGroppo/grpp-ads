#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "============================================"
echo "  Agency OS - Iniciando Aplicativo..."
echo "============================================"

if [ ! -f "$ROOT_DIR/frontend/dist/index.html" ]; then
  echo "[1/4] Gerando build do Frontend..."
  (cd "$ROOT_DIR/frontend" && ([ -d node_modules ] || npm install) && npm run build)
fi

if [ ! -d "$ROOT_DIR/backend/.venv" ]; then
  echo "[2/4] Preparando motor Python..."
  python3 -m venv "$ROOT_DIR/backend/.venv"
  "$ROOT_DIR/backend/.venv/bin/pip" install -r "$ROOT_DIR/backend/requirements.txt"
fi

if [ ! -d "$ROOT_DIR/desktop/node_modules" ]; then
  echo "[3/4] Instalando Electron Desktop..."
  (cd "$ROOT_DIR/desktop" && npm install)
fi

echo "[4/4] Abrindo aplicativo Agency OS..."
cd "$ROOT_DIR/desktop"
npm start
