from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.routers import creatives, metrics, operations, prospects, reports

app = FastAPI(
    title="Agency OS API",
    version="0.1.0",
    description="Micro-backend de automações, integrações e IA para o Agency OS.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.frontend_url,
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(prospects.router)
app.include_router(metrics.router)
app.include_router(reports.router)
app.include_router(creatives.router)
app.include_router(operations.router)


@app.get("/health")
async def health_check() -> dict:
    return {
        "status": "ok",
        "services": {
            "supabase_configured": bool(settings.supabase_url and settings.supabase_service_role_key),
            "gemini_configured": bool(settings.gemini_api_key),
            "google_places_configured": bool(settings.google_places_api_key),
            "pexels_configured": bool(settings.pexels_api_key),
        },
    }


# Modo Aplicativo Unificado: serve a build do React (frontend/dist) direto pelo FastAPI
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
