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
export type CreativeFormat = 'feed' | 'stories_reels'

export interface ReelsScene {
  time_range: string
  visual: string
  narration: string
  on_screen_text: string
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
  asset_url: string
  status: string
  created_at: string
}

export type ModuleId =
  | 'dashboard_clientes'
  | 'prospeccao'
  | 'performance'
  | 'relatorios'
  | 'estudio_criativo'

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
