from fastapi import APIRouter

router = APIRouter(prefix="/api/creatives", tags=["creatives"])


@router.get("/status")
async def creatives_phase_status() -> dict:
    return {
        "phase": 3,
        "status": "planned",
        "message": "Estúdio Criativo (estáticos e roteiros/vídeos Reels) será ativado na Fase 3.",
    }
