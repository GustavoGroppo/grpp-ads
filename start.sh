#!/usr/bin/env bash
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "============================================"
echo "  Agency OS - Iniciando ambiente local..."
echo "============================================"

if [ ! -d "$ROOT_DIR/frontend/node_modules" ]; then
  echo "[1/3] Instalando dependencias do Frontend..."
  (cd "$ROOT_DIR/frontend" && npm install)
fi

if [ ! -d "$ROOT_DIR/backend/.venv" ]; then
  echo "[2/3] Criando ambiente Python e instalando dependencias..."
  python3 -m venv "$ROOT_DIR/backend/.venv"
  "$ROOT_DIR/backend/.venv/bin/pip" install -r "$ROOT_DIR/backend/requirements.txt"
fi

echo "[3/3] Subindo Backend FastAPI (8000) e Frontend Vite (5173)..."
(cd "$ROOT_DIR/backend" && .venv/bin/uvicorn app.main:app --reload --port 8000) &
BACKEND_PID=$!

trap "kill $BACKEND_PID 2>/dev/null || true" EXIT

cd "$ROOT_DIR/frontend"
npm run dev
