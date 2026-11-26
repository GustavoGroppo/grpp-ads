# Agency OS

Aplicativo interno (Desktop Nativo, PWA Instalável e Web) para centralizar a operação solo-founder de agência de marketing digital: **Landing Pages**, **Google Ads**, **Google Meu Negócio** e **Automação**.

## Arquitetura do Monorepo

```text
/
├── schema.sql              # Schema PostgreSQL + Storage bucket (Supabase)
├── .env.example            # Template com todas as chaves (Supabase, FastAPI, Gemini, Ads, GA4)
├── start.bat / start.sh    # Inicialização com 1 clique no modo Aplicativo Desktop
├── desktop/                # Aplicativo Desktop Nativo (Electron + instalador .exe/.dmg/.AppImage)
├── frontend/               # React (Vite) + TypeScript + Tailwind + Recharts + dnd-kit + PWA
└── backend/                # Micro-backend Python (FastAPI) para Webscraping, Monitor SSL, Ads 10/10, IA e PDFs
```

## Como Abrir como Aplicativo Desktop

### Jeito Rápido (Windows / Mac / Linux)
1. Clone o repositório e entre na pasta:
   ```bash
   git clone https://github.com/GustavoGroppo/grpp-ads.git
   cd grpp-ads
   ```
2. **Windows:** dê um duplo clique em `start.bat` (ou execute `.\start.bat`).
   **Mac / Linux:** execute `./start.sh`.

Ele constrói o app, inicia o motor Python em segundo plano (sem janelas de terminal) e abre a janela nativa do **Agency OS**.

### Gerar Instalador `.exe` (Windows) ou `.dmg` (Mac)
```bash
cd frontend && npm install && npm run build
cd ../desktop && npm install
npm run build:win   # Gera instalador .exe e versão portátil em desktop/dist/
# ou npm run build:mac / npm run build:linux
```

### Instalar direto pelo Navegador (PWA)
Se hospedar o sistema online (ou rodar via `npm run dev`), clique em **Instalar Aplicativo** no rodapé da barra lateral (Chrome / Edge) para criar o ícone nativo na Área de Trabalho e abrir sem barra de navegador.
