@echo off
title Agency OS - Aplicativo Desktop
echo ============================================
echo   Agency OS - Iniciando Aplicativo...
echo ============================================

cd /d "%~dp0"

echo [1/4] Atualizando build do Frontend...
cd frontend
if not exist "node_modules" call npm install
call npm run build
cd ..

if not exist "backend\.venv\Scripts\uvicorn.exe" (
  echo [2/4] Preparando motor Python...
  cd backend
  if not exist ".venv" (
    python -m venv .venv 2>nul || py -3 -m venv .venv
  )
  if exist ".venv\Scripts\activate.bat" (
    call .venv\Scripts\activate.bat
    pip install -r requirements.txt
  ) else (
    echo AVISO: Python nao encontrado no PATH. Instale Python 3.11+ marcando "Add to PATH".
  )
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
