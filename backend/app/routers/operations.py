from fastapi import APIRouter
from pydantic import BaseModel

from app.services.ads_generator_service import (
    AdsCampaignPlan,
    AdsCampaignRequest,
    CampaignEvaluateRequest,
    CampaignEvaluationResponse,
    evaluate_campaign_health,
    generate_google_ads_campaign,
)
from app.services.landing_page_service import (
    LandingPageGenerateRequest,
    LandingPageGenerateResponse,
    LandingPageLovablePromptRequest,
    LandingPageLovablePromptResponse,
    LandingPageRenderImageRequest,
    LandingPageRenderImageResponse,
    capture_html_to_png_data_url,
    generate_landing_page_model,
    regenerate_lovable_prompt_only,
)
from app.services.operations_service import (
    BrandExtractRequest,
    BrandExtractResponse,
    SiteMonitorResult,
    SiteMonitorTarget,
    extract_brand_from_site,
    monitor_websites_batch,
)
from app.services.proposal_service import (
    ProposalRequest,
    ProposalResponse,
    build_proposal,
)

router = APIRouter(prefix="/api/operations", tags=["operations"])


class MonitorBatchRequest(BaseModel):
    targets: list[SiteMonitorTarget]


@router.post("/monitor-sites", response_model=list[SiteMonitorResult])
async def monitor_sites(payload: MonitorBatchRequest) -> list[SiteMonitorResult]:
    return await monitor_websites_batch(payload.targets)


@router.post("/extract-brand", response_model=BrandExtractResponse)
async def extract_brand(payload: BrandExtractRequest) -> BrandExtractResponse:
    return await extract_brand_from_site(payload)


@router.post("/landing-page/generate", response_model=LandingPageGenerateResponse)
async def create_landing_page_model(
    payload: LandingPageGenerateRequest,
) -> LandingPageGenerateResponse:
    return await generate_landing_page_model(payload)


@router.post("/landing-page/render-image", response_model=LandingPageRenderImageResponse)
async def render_landing_page_image(
    payload: LandingPageRenderImageRequest,
) -> LandingPageRenderImageResponse:
    width = 420 if payload.viewport == "mobile" else 1240
    scale = 2.0 if payload.viewport == "mobile" else 1.35
    data_url = await capture_html_to_png_data_url(
        payload.html_code,
        width=width,
        scale=scale,
    )
    if not data_url:
        return LandingPageRenderImageResponse(
            ok=False,
            viewport=payload.viewport,
            error="Motor Chromium/Edge headless não disponível neste servidor; usando captura local do navegador.",
        )
    return LandingPageRenderImageResponse(
        ok=True,
        image_data_url=data_url,
        viewport=payload.viewport,
    )


@router.post("/landing-page/lovable-prompt", response_model=LandingPageLovablePromptResponse)
async def rebuild_lovable_prompt(
    payload: LandingPageLovablePromptRequest,
) -> LandingPageLovablePromptResponse:
    return await regenerate_lovable_prompt_only(payload)


@router.post("/ads-campaign", response_model=AdsCampaignPlan)
async def create_ads_campaign(payload: AdsCampaignRequest) -> AdsCampaignPlan:
    return await generate_google_ads_campaign(payload)


@router.post("/ads-evaluate", response_model=CampaignEvaluationResponse)
async def evaluate_ads(payload: CampaignEvaluateRequest) -> CampaignEvaluationResponse:
    return evaluate_campaign_health(payload)


@router.post("/proposals/generate", response_model=ProposalResponse)
async def create_proposal(payload: ProposalRequest) -> ProposalResponse:
    return build_proposal(payload)
