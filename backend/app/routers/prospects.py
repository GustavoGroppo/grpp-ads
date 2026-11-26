from fastapi import APIRouter
from pydantic import BaseModel

from app.services.places_service import PlacesSearchResponse, search_local_businesses
from app.services.gemini_service import PitchRequest, PitchResponse, generate_prospect_pitch
from app.services.scraper_service import (
    AuditedDiscoveryResponse,
    SiteAuditReport,
    SiteShowcaseRequest,
    SiteShowcaseResponse,
    audit_company_website,
    discover_and_audit_businesses,
    generate_site_showcase,
)

router = APIRouter(prefix="/api/prospects", tags=["prospects"])


class PlacesSearchRequest(BaseModel):
    niche: str
    city: str


class WebsiteAuditRequest(BaseModel):
    website_url: str
    niche: str = ""


@router.post("/search", response_model=PlacesSearchResponse)
async def search_places(payload: PlacesSearchRequest) -> PlacesSearchResponse:
    return await search_local_businesses(payload.niche, payload.city)


@router.post("/discover", response_model=AuditedDiscoveryResponse)
async def discover_leads_with_audit(payload: PlacesSearchRequest) -> AuditedDiscoveryResponse:
    """Busca empresas locais e executa webscraping/auditoria técnica no site de cada uma."""
    return await discover_and_audit_businesses(payload.niche, payload.city)


@router.post("/audit-site", response_model=SiteAuditReport)
async def audit_single_site(payload: WebsiteAuditRequest) -> SiteAuditReport:
    """Faz scraping em um site específico para detectar SSL, WhatsApp, Pixel, GA4 e cores."""
    return await audit_company_website(payload.website_url, payload.niche)


@router.post("/showcase", response_model=SiteShowcaseResponse)
async def create_site_showcase(payload: SiteShowcaseRequest) -> SiteShowcaseResponse:
    """Gera a prévia HTML de um site moderno com a identidade visual do lead + proposta comercial."""
    return generate_site_showcase(payload)


@router.post("/pitch", response_model=PitchResponse)
async def create_pitch(payload: PitchRequest) -> PitchResponse:
    return await generate_prospect_pitch(payload)
