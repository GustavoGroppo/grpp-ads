from fastapi import APIRouter

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("/status")
async def reports_phase_status() -> dict:
    return {
        "phase": 2,
        "status": "planned",
        "message": "Resumo executivo com Gemini e exportação PDF serão ativados na Fase 2.",
    }
