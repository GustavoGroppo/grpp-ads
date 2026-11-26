from fastapi import APIRouter, HTTPException

from app.services.creative_service import (
    CreativeGenerationRequest,
    CreativeGenerationResponse,
    PhotoGenerateRequest,
    PhotoGenerateResponse,
    ProxyImageRequest,
    ProxyImageResponse,
    StockPhotoSearchRequest,
    StockPhotoSearchResponse,
    fetch_image_as_data_url,
    generate_creative_concept,
    generate_creative_photo,
    search_stock_photos,
)

router = APIRouter(prefix="/api/creatives", tags=["creatives"])


@router.post("/generate", response_model=CreativeGenerationResponse)
async def create_creative(
    payload: CreativeGenerationRequest,
) -> CreativeGenerationResponse:
    """Gera conceito de criativo estático (Feed/Stories) ou roteiro cena a cena de Reels com base no Brand Kit."""
    return await generate_creative_concept(payload)


@router.post("/generate-photo", response_model=PhotoGenerateResponse)
async def create_creative_photo(
    payload: PhotoGenerateRequest,
) -> PhotoGenerateResponse:
    """Gera fotografia publicitária profissional sem texto via Google Imagen / Gemini."""
    return await generate_creative_photo(payload)


@router.post("/stock-photos", response_model=StockPhotoSearchResponse)
async def find_stock_photos(
    payload: StockPhotoSearchRequest,
) -> StockPhotoSearchResponse:
    """Busca fotos reais de alta resolução via Pexels API (ou Openverse)."""
    return await search_stock_photos(payload)


@router.post("/proxy-image", response_model=ProxyImageResponse)
async def proxy_creative_image(
    payload: ProxyImageRequest,
) -> ProxyImageResponse:
    """Converte URL externa de foto ou logo em Data URL base64 para exportação PNG sem erro CORS."""
    try:
        return await fetch_image_as_data_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Não foi possível carregar a imagem: {exc}") from exc
