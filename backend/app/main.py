from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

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
        },
    }
