from fastapi import APIRouter

from app.services.creative_service import (
    CreativeGenerationRequest,
    CreativeGenerationResponse,
    generate_creative_concept,
)

router = APIRouter(prefix="/api/creatives", tags=["creatives"])


@router.post("/generate", response_model=CreativeGenerationResponse)
async def create_creative(
    payload: CreativeGenerationRequest,
) -> CreativeGenerationResponse:
    """Gera conceito de criativo estático (Feed/Stories) ou roteiro cena a cena de Reels com base no Brand Kit."""
    return await generate_creative_concept(payload)
