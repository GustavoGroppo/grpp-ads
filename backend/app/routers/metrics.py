from fastapi import APIRouter

router = APIRouter(prefix="/api/metrics", tags=["metrics"])


@router.get("/status")
async def metrics_phase_status() -> dict:
    return {
        "phase": 2,
        "status": "planned",
        "message": "Importação CSV e sincronização Google Ads / GA4 serão ativadas na Fase 2.",
    }
