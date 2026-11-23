# Agency OS

Sistema operacional interno (single-user/admin) para centralizar a operação de agência de marketing digital, gestão de tráfego e criação de sites.

## Arquitetura do Monorepo

```text
/
├── schema.sql              # Schema inicial PostgreSQL + Storage bucket (Supabase)
├── .env.example            # Template com todas as variáveis (Supabase, FastAPI, Gemini, Ads, GA4)
├── frontend/               # React (Vite) + TypeScript + Tailwind CSS + dnd-kit + Recharts + Lucide
│   └── src/
│       ├── lib/            # Cliente Supabase, formatação BRL/datas e detecção de oportunidades
│       ├── services/       # Serviços isolados (clientsService, prospectsService, placesService, aiService)
│       ├── components/     # Módulos: Dashboard & Clientes, Prospecção Kanban, Placeholders Fase 2/3
│       └── types/          # Tipos TypeScript alinhados com schema.sql
└── backend/                # Micro-backend Python (FastAPI) para APIs externas, IA, PDFs e vídeos
    └── app/
        ├── core/           # Configurações (pydantic-settings)
        ├── routers/        # Endpoints REST (/api/prospects, /api/metrics, /api/reports, /api/creatives)
        └── services/       # Clientes isolados (Google Places API, Gemini API)
```

## Como Rodar Localmente (Fase 1)

### 1. Banco de Dados (Opcional na Fase 1 — funciona com Mock Local se não preenchido)
1. Crie um projeto no **Supabase**.
2. Copie o conteúdo de [`schema.sql`](./schema.sql) e execute no **SQL Editor** do Supabase.
3. Copie `.env.example` para `frontend/.env` e `backend/.env` e preencha suas credenciais.
   > Sem chaves preenchidas, o frontend roda automaticamente com armazenamento local persistido em `localStorage` e respostas simuladas nas APIs externas.

### 2. Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```

### 3. Backend FastAPI (`http://localhost:8000`) — Opcional / Recomendado
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
