from fastapi import APIRouter
from pydantic import BaseModel

from app.services.places_service import PlacesSearchResponse, search_local_businesses
from app.services.gemini_service import PitchRequest, PitchResponse, generate_prospect_pitch

router = APIRouter(prefix="/api/prospects", tags=["prospects"])


class PlacesSearchRequest(BaseModel):
    niche: str
    city: str


@router.post("/search", response_model=PlacesSearchResponse)
async def search_places(payload: PlacesSearchRequest) -> PlacesSearchResponse:
    return await search_local_businesses(payload.niche, payload.city)


@router.post("/pitch", response_model=PitchResponse)
async def create_pitch(payload: PitchRequest) -> PitchResponse:
    return await generate_prospect_pitch(payload)
