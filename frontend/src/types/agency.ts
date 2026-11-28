export type ClientStatus = 'ativo' | 'pausado' | 'cancelado'

export interface BrandColors {
  primary: string
  secondary: string
  accent: string
}

export interface Client {
  id: string
  name: string
  niche: string
  monthly_fee: number
  billing_day: number
  status: ClientStatus
  website_url: string
  google_ads_id: string
  ga4_property_id: string
  meta_ads_id: string
  brand_colors: BrandColors
  tone_of_voice: string
  logo_url: string
  notes: string
  created_at: string
}

export type ClientInput = Omit<Client, 'id' | 'created_at'>

export type ProspectStage =
  | 'novo'
  | 'contato_feito'
  | 'reuniao'
  | 'proposta'
  | 'fechado'
  | 'perdido'

export interface Prospect {
  id: string
  company_name: string
  niche: string
  city: string
  phone: string
  website_url: string
  google_rating: number | null
  reviews_count: number
  stage: ProspectStage
  audit_notes: string
  converted_client_id: string | null
  created_at: string
}

export type ProspectInput = Omit<Prospect, 'id' | 'created_at' | 'converted_client_id'>

export interface SiteAuditReport {
  has_website: boolean
  is_https: boolean
  reachable: boolean
  page_title: string
  meta_description: string
  has_whatsapp_cta: boolean
  has_google_tag: boolean
  has_meta_pixel: boolean
  has_mobile_viewport?: boolean
  instagram_handle?: string
  extracted_email?: string
  extracted_phone?: string
  detected_colors: BrandColors
  opportunity_score: number
  issues: string[]
  pitch_hooks: string[]
}

export interface PlaceCandidate {
  company_name: string
  niche: string
  city: string
  phone: string
  website_url: string
  google_rating: number | null
  reviews_count: number
  opportunities: string[]
  audit?: SiteAuditReport
}

export interface PlacesSearchResult {
  is_mock: boolean
  query: string
  results: PlaceCandidate[]
}

export interface SiteShowcaseResult {
  company_name: string
  primary_color: string
  proposal_text: string
  showcase_html: string
}

export interface PitchResult {
  is_mock: boolean
  message: string
  audit_points: string[]
}

export type MetricSource = 'google_ads' | 'ga4' | 'meta_ads'

export interface MetricSnapshot {
  id: string
  client_id: string
  period_start: string
  period_end: string
  period_label: string
  source: MetricSource
  spend: number
  impressions: number
  clicks: number
  conversions: number
  cpc: number
  roas: number
  sessions: number
  created_at: string
}

export type MetricSnapshotInput = Omit<MetricSnapshot, 'id' | 'created_at'>

export type ReportProfile = 'auto' | 'paid_media' | 'website_only'

export interface KpiExplanation {
  metric: string
  meaning: string
}

export interface ExecutiveReportAnalysis {
  resolved_profile?: 'paid_media' | 'website_only'
  headline: string
  overview: string
  kpi_explanations: KpiExplanation[]
  highlights: string[]
  attention_points: string[]
  next_steps: string[]
}

export interface ClientReport {
  id: string
  client_id: string
  client_name: string
  period_label: string
  analysis: ExecutiveReportAnalysis
  ai_summary: string
  pdf_url: string
  pdf_base64?: string
  created_at: string
}

export type CreativeType = 'image' | 'video'
export type CreativeFormat = 'feed' | 'portrait_4_5' | 'stories_reels'

export interface ReelsScene {
  time_range: string
  visual: string
  narration: string
  on_screen_text: string
}

export type ImageProvider =
  | 'auto'
  | 'cloudflare'
  | 'pollinations'
  | 'gemini'
  | 'openai'
  | 'fal'

export type PhotoStylePreset =
  | 'studio'
  | 'environment'
  | 'specialist'
  | 'product'
  | 'macro'
  | 'lifestyle'
  | 'tech'
  | 'before_after'

export interface PhotoGenerateResult {
  configured: boolean
  provider: string
  data_url: string
  images?: string[]
  prompt_used: string
  error: string
}

export interface StockPhotoItem {
  id: string
  title: string
  photographer: string
  source: string
  thumb_url: string
  full_url: string
}

export interface StockPhotoSearchResult {
  source: string
  query: string
  photos: StockPhotoItem[]
  needs_key: boolean
  error: string
}

export interface CreativeItem {
  id: string
  client_id: string
  type: CreativeType
  format: CreativeFormat
  headline: string
  subheadline: string
  cta_text: string
  caption: string
  hashtags: string[]
  reels_scenes: ReelsScene[]
  prompt_used: string
  visual_prompt?: string
  asset_url: string
  status: string
  created_at: string
}

export type ServicePillar = 'landing_page' | 'google_ads' | 'gbp' | 'automation'

export interface ChecklistTask {
  task_key: string
  pillar: ServicePillar
  title: string
  completed: boolean
}

export interface SiteDiagnosticCheck {
  category: 'performance' | 'seguranca' | 'seo' | 'conversao' | string
  label: string
  status: 'ok' | 'warning' | 'critical' | string
  detail: string
  recommendation?: string
}

export interface SiteMonitorResult {
  client_id: string
  client_name: string
  website_url: string
  status: 'online' | 'warning' | 'offline' | 'no_url'
  http_code: number | null
  response_time_ms: number | null
  is_https: boolean
  ssl_days_remaining: number | null
  has_whatsapp_cta: boolean
  has_google_tag: boolean
  has_meta_pixel: boolean
  page_title: string
  meta_description?: string
  h1_text?: string
  h1_count?: number
  has_viewport?: boolean
  has_canonical?: boolean
  has_og_tags?: boolean
  has_schema_org?: boolean
  has_phone_cta?: boolean
  forms_count?: number
  images_total?: number
  images_missing_alt?: number
  html_kb?: number
  compression?: string
  health_score?: number
  pillar_scores?: Record<string, number>
  checks?: SiteDiagnosticCheck[]
  recommendations?: string[]
  alerts: string[]
  checked_at: string
}

export interface BrandExtractResult {
  ok: boolean
  website_url: string
  site_name: string
  description: string
  logo_url: string
  primary_color: string
  secondary_color: string
  accent_color: string
  palette: string[]
  error: string
}

export type LandingPageStyle = 'luxury_dark' | 'clean_clinic' | 'direct_conversion'
export type LandingPageVisualMode = 'auto' | 'ai' | 'stock' | 'none'
export type LovablePresetType =
  | 'matched'
  | 'luxury_editorial'
  | 'clean_minimal'
  | 'high_conversion'

export interface LandingPageGenerateResult {
  is_mock_ai: boolean
  style: LandingPageStyle | string
  copy: {
    hero_badge: string
    hero_headline: string
    hero_subheadline: string
    hero_cta: string
    benefits: Array<{ title: string; desc: string }>
    steps: Array<{ title: string; desc: string }>
    testimonials: Array<{ author: string; quote: string }>
    faqs: Array<{ q: string; a: string }>
  }
  html_code: string
  preview_image_data_url?: string
  mobile_image_data_url?: string
  visual_sources_used?: string[]
  lovable_prompt?: string
  whatsapp_pitch: string
  why_landing_page_sells?: string
  element_explanations?: Array<{
    element: string
    what_it_is: string
    how_it_converts: string
  }>
  client_explanation_whatsapp?: string
}

export interface LandingPageRenderImageResult {
  ok: boolean
  image_data_url: string
  viewport: 'desktop' | 'mobile' | string
  error?: string
}

export interface LandingPageLovablePromptResult {
  lovable_prompt: string
  is_mock_ai: boolean
}

export interface AdGroupPlan {
  name: string
  intent: string
  exact_keywords: string[]
  phrase_keywords: string[]
}

export interface AdsCampaignPlan {
  is_mock_ai: boolean
  scraped_from_site: boolean
  site_summary: string
  quality_score_alignment: string[]
  recommended_settings: Record<string, string>
  ad_groups: AdGroupPlan[]
  negative_keywords: string[]
  rsa_headlines: string[]
  rsa_descriptions: string[]
  sitelinks: Array<{ title: string; desc: string }>
  callouts: string[]
}

export interface OptimizationSuggestion {
  severity: 'alta' | 'media' | 'ok'
  area: string
  diagnosis: string
  action: string
}

export interface CampaignEvaluationResponse {
  health_score: number
  health_label: string
  kpis_summary: Record<string, string>
  suggestions: OptimizationSuggestion[]
}

export type ProposalMode = 'presentation' | 'commercial'

export interface PortfolioSiteItem {
  name: string
  niche: string
  website_url: string
}

export interface ProposalRequestPayload {
  client_name: string
  niche: string
  city: string
  mode: ProposalMode
  services: ServicePillar[]
  primary_color: string
  setup_lp: number
  setup_ads: number
  setup_gbp: number
  setup_automation: number
  setup_discount_pct?: number
  monthly_ads_fee: number
  monthly_lp_hosting_fee: number
  monthly_gbp_fee: number
  monthly_automation_fee: number
  ad_spend_budget: number
  domain_yearly_cost: number
  hosting_monthly_cost: number
  hosting_provider?: string
  contract_months?: number
  portfolio_sites?: PortfolioSiteItem[]
  estimated_clicks: number
  estimated_leads: number
  estimated_sales: number
  estimated_revenue: number
  validity_days: number
  payment_terms: string
}

export interface ProposalResponseData {
  mode: ProposalMode
  total_setup: number
  total_monthly_agency: number
  total_client_direct_monthly: number
  whatsapp_summary: string
  pdf_base64?: string
}

export type ModuleId =
  | 'dashboard_clientes'
  | 'prospeccao'
  | 'propostas_precos'
  | 'google_ads'
  | 'performance'
  | 'relatorios'
  | 'estudio_criativo'
  | 'central_solo'

export const PROSPECT_STAGES: ReadonlyArray<{
  id: ProspectStage
  label: string
  dotColor: string
}> = [
  { id: 'novo', label: 'Novo', dotColor: 'bg-zinc-400' },
  { id: 'contato_feito', label: 'Contato Feito', dotColor: 'bg-blue-400' },
  { id: 'reuniao', label: 'Reunião', dotColor: 'bg-sky-400' },
  { id: 'proposta', label: 'Proposta', dotColor: 'bg-amber-400' },
  { id: 'fechado', label: 'Fechado', dotColor: 'bg-emerald-400' },
  { id: 'perdido', label: 'Perdido', dotColor: 'bg-rose-400' },
]

export const CLIENT_STATUS_OPTIONS: ReadonlyArray<{
  value: ClientStatus
  label: string
}> = [
  { value: 'ativo', label: 'Ativo' },
  { value: 'pausado', label: 'Pausado' },
  { value: 'cancelado', label: 'Cancelado' },
]

export interface SystemHealthStatus {
  status: string
  services: {
    supabase_configured: boolean
    gemini_configured: boolean
    openai_configured?: boolean
    fal_configured?: boolean
    cloudflare_configured?: boolean
    pollinations_configured?: boolean
    google_places_configured: boolean
    pixabay_configured?: boolean
    pexels_configured?: boolean
    unsplash_configured?: boolean
    google_ads_configured?: boolean
    ga4_configured?: boolean
  }
}

export interface GoogleAdsCampaignRow {
  name: string
  status: string
  channel: string
  impressions: number
  clicks: number
  spend: number
  conversions: number
  ctr: number
  cpc: number
  cpl: number
  conv_rate: number
  roas: number
  impression_share: number
}

export interface GoogleAdsKeywordRow {
  keyword: string
  match_type: string
  campaign_name: string
  impressions: number
  clicks: number
  spend: number
  conversions: number
  ctr: number
}

export interface GoogleAdsSearchTermRow {
  term: string
  campaign_name: string
  impressions: number
  clicks: number
  spend: number
  conversions: number
  ctr: number
}

export interface GoogleAdsDeviceRow {
  device: string
  impressions: number
  clicks: number
  spend: number
  conversions: number
  share_pct: number
}

export interface GoogleAdsDemographicRow {
  label: string
  impressions: number
  clicks: number
  spend: number
  conversions: number
  share_pct: number
  ctr: number
  cpl: number
}

export interface Ga4PageRow {
  page_path: string
  views: number
  sessions: number
  conversions: number
}

export interface Ga4ChannelRow {
  channel: string
  sessions: number
  conversions: number
  share_pct: number
}

export interface GoogleAdsInsights {
  period_note: string
  campaigns: GoogleAdsCampaignRow[]
  keywords: GoogleAdsKeywordRow[]
  search_terms: GoogleAdsSearchTermRow[]
  devices: GoogleAdsDeviceRow[]
  age_groups?: GoogleAdsDemographicRow[]
  genders?: GoogleAdsDemographicRow[]
  ga4_pages?: Ga4PageRow[]
  ga4_channels?: Ga4ChannelRow[]
}

export interface MetricsSyncResult {
  ok: boolean
  google_ads_synced: boolean
  ga4_synced: boolean
  imported_count: number
  snapshots?: MetricSnapshot[]
  daily_snapshots?: MetricSnapshot[]
  ads_insights?: GoogleAdsInsights | null
  warnings: string[]
  error: string
}

declare global {
  interface Window {
    agencyDesktop?: {
      isDesktopApp?: boolean
      platform?: string
      captureHtmlToPng?: (payload: { html: string; width: number }) => Promise<string>
      copyPngToClipboard?: (dataUrl: string) => Promise<boolean>
    }
  }
}

