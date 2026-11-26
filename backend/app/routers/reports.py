from fastapi import APIRouter

from app.services.report_service import (
    GenerateReportRequest,
    GenerateReportResponse,
    generate_executive_report,
)

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.post("/generate", response_model=GenerateReportResponse)
async def create_client_report(payload: GenerateReportRequest) -> GenerateReportResponse:
    """Consolida métricas do período, gera análise executiva didática e exporta PDF em base64."""
    return await generate_executive_report(payload)
