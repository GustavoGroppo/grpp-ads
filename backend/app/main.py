from pathlib import Path
from dotenv import dotenv_values
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from app.core.config import ROOT_ENV, settings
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


class EnvSaveRequest(BaseModel):
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    gemini_api_key: str = ""
    pexels_api_key: str = ""
    google_places_api_key: str = ""
    agency_name: str = ""


def _clean_env_val(value: str) -> str:
    return value.replace("\r", "").replace("\n", "").strip()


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


@app.post("/api/system/save-env")
async def save_root_env(payload: EnvSaveRequest) -> dict:
    try:
        existing = dotenv_values(ROOT_ENV) if ROOT_ENV.exists() else {}

        def pick(new_val: str, *keys: str, default: str = "") -> str:
            cleaned = _clean_env_val(new_val)
            if cleaned:
                return cleaned
            for key in keys:
                prev = _clean_env_val(str(existing.get(key) or ""))
                if prev:
                    return prev
            return default

        supa_url = pick(payload.supabase_url, "VITE_SUPABASE_URL", "SUPABASE_URL")
        supa_anon = pick(payload.supabase_anon_key, "VITE_SUPABASE_ANON_KEY")
        supa_srv = pick(payload.supabase_service_role_key, "SUPABASE_SERVICE_ROLE_KEY")
        gemini_key = pick(payload.gemini_api_key, "GEMINI_API_KEY")
        pexels_key = pick(payload.pexels_api_key, "PEXELS_API_KEY")
        places_key = pick(payload.google_places_api_key, "GOOGLE_PLACES_API_KEY")
        agency = pick(payload.agency_name, "AGENCY_NAME", default="Agency OS")

        lines = [
            "# Gerado pelo Agency OS (Conexoes & Setup)",
            f"VITE_SUPABASE_URL={supa_url}",
            f"VITE_SUPABASE_ANON_KEY={supa_anon}",
            f"SUPABASE_URL={supa_url}",
            f"SUPABASE_SERVICE_ROLE_KEY={supa_srv}",
            f"SUPABASE_STORAGE_BUCKET={_clean_env_val(str(existing.get('SUPABASE_STORAGE_BUCKET') or 'agency-assets'))}",
            "",
            "BACKEND_HOST=0.0.0.0",
            "BACKEND_PORT=8000",
            "FRONTEND_URL=http://localhost:5173",
            "VITE_API_BASE_URL=http://localhost:8000",
            "",
            f"GEMINI_API_KEY={gemini_key}",
            f"GEMINI_MODEL={_clean_env_val(str(existing.get('GEMINI_MODEL') or 'gemini-2.5-flash'))}",
            f"GEMINI_IMAGE_MODEL={_clean_env_val(str(existing.get('GEMINI_IMAGE_MODEL') or 'imagen-3.0-generate-002'))}",
            f"PEXELS_API_KEY={pexels_key}",
            f"GOOGLE_PLACES_API_KEY={places_key}",
            f"AGENCY_NAME={agency}",
            "",
        ]
        ROOT_ENV.write_text("\n".join(lines), encoding="utf-8")

        settings.supabase_url = supa_url
        settings.supabase_service_role_key = supa_srv
        settings.gemini_api_key = gemini_key
        settings.pexels_api_key = pexels_key
        settings.google_places_api_key = places_key
        settings.agency_name = agency

        return {
            "ok": True,
            "env_path": str(ROOT_ENV),
            "needs_rebuild": bool(_clean_env_val(payload.supabase_url) or _clean_env_val(payload.supabase_anon_key)),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Falha ao salvar .env: {exc}") from exc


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
