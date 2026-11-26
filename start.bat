@echo off
title Agency OS - Aplicativo Desktop
echo ============================================
echo   Agency OS - Iniciando Aplicativo...
echo ============================================

cd /d "%~dp0"

if not exist "frontend\dist\index.html" (
  echo [1/4] Gerando build do Frontend...
  cd frontend
  if not exist "node_modules" call npm install
  call npm run build
  cd ..
)

if not exist "backend\.venv" (
  echo [2/4] Preparando motor Python...
  cd backend
  python -m venv .venv
  call .venv\Scripts\activate.bat
  pip install -r requirements.txt
  cd ..
)

if not exist "desktop\node_modules" (
  echo [3/4] Instalando Electron Desktop...
  cd desktop
  call npm install
  cd ..
)

echo [4/4] Abrindo janela do Agency OS...
cd desktop
call npm start
