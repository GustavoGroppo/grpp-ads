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
from app.services.operations_service import (
    BrandExtractRequest,
    BrandExtractResponse,
    LandingPageGenerateRequest,
    LandingPageGenerateResponse,
    SiteMonitorResult,
    SiteMonitorTarget,
    extract_brand_from_site,
    generate_landing_page_model,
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


@router.post("/ads-campaign", response_model=AdsCampaignPlan)
async def create_ads_campaign(payload: AdsCampaignRequest) -> AdsCampaignPlan:
    return await generate_google_ads_campaign(payload)


@router.post("/ads-evaluate", response_model=CampaignEvaluationResponse)
async def evaluate_ads(payload: CampaignEvaluateRequest) -> CampaignEvaluationResponse:
    return evaluate_campaign_health(payload)


@router.post("/proposals/generate", response_model=ProposalResponse)
async def create_proposal(payload: ProposalRequest) -> ProposalResponse:
    return build_proposal(payload)
