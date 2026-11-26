@echo off
title Agency OS - Frontend & Backend
echo ============================================
echo   Agency OS - Iniciando ambiente local...
echo ============================================

cd /d "%~dp0"

if not exist "frontend\node_modules" (
  echo [1/3] Instalando dependencias do Frontend...
  cd frontend
  call npm install
  cd ..
)

if not exist "backend\.venv" (
  echo [2/3] Criando ambiente Python e instalando dependencias...
  cd backend
  python -m venv .venv
  call .venv\Scripts\activate.bat
  pip install -r requirements.txt
  cd ..
)

echo [3/3] Subindo Backend (porta 8000) e Frontend (porta 5173)...
start "Agency OS Backend (FastAPI)" cmd /k "cd /d "%~dp0backend" && call .venv\Scripts\activate.bat && uvicorn app.main:app --reload --port 8000"
start "Agency OS Frontend (Vite)" cmd /k "cd /d "%~dp0frontend" && npm run dev"

echo.
echo Pronto! Verifique a janela "Agency OS Frontend" e abra o link exibido no seu navegador.
pause
