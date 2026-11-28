from fastapi import APIRouter

from app.services.metrics_sync_service import (
    MetricsSyncRequest,
    MetricsSyncResponse,
    is_ga4_configured,
    is_google_ads_configured,
    sync_client_ads_and_ga4,
)

router = APIRouter(prefix="/api/metrics", tags=["metrics"])


@router.get("/status")
async def metrics_phase_status() -> dict:
    ads_ok = is_google_ads_configured()
    ga4_ok = is_ga4_configured()
    return {
        "phase": 2,
        "status": "active" if (ads_ok or ga4_ok) else "awaiting_credentials",
        "google_ads_configured": ads_ok,
        "ga4_configured": ga4_ok,
        "message": "Sincronização automática Google Ads API + GA4 Data API pronta.",
    }


@router.post("/sync", response_model=MetricsSyncResponse)
async def sync_metrics(payload: MetricsSyncRequest) -> MetricsSyncResponse:
    return await sync_client_ads_and_ga4(payload)
