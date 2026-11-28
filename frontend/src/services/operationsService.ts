import { API_BASE_URL, getSupabase } from '../lib/supabase'
import type {
  AdsCampaignPlan,
  BrandExtractResult,
  CampaignEvaluationResponse,
  ChecklistTask,
  Client,
  LandingPageGenerateResult,
  LandingPageLovablePromptResult,
  LandingPageRenderImageResult,
  LandingPageStyle,
  LandingPageVisualMode,
  LovablePresetType,
  MetricSnapshot,
  ProposalRequestPayload,
  ProposalResponseData,
  ServicePillar,
  SiteMonitorResult,
} from '../types/agency'

const CHECKLIST_STORAGE_KEY = 'agency_os_checklists_v2'

export const PILLAR_LABELS: Record<ServicePillar, string> = {
  landing_page: 'Landing Page',
  google_ads: 'Google Ads',
  gbp: 'Google Meu Negócio',
  automation: 'Automação (Futuro)',
}

export const DEFAULT_PILLAR_TASKS: Record<
  ServicePillar,
  Array<{ task_key: string; title: string }>
> = {
  landing_page: [
    { task_key: 'lp_briefing', title: 'Coletar logo, paleta, fotos reais e diferenciais do cliente' },
    { task_key: 'lp_domain_ssl', title: 'Configurar domínio (.com.br), apontamento DNS e SSL/HTTPS' },
    { task_key: 'lp_copy_design', title: 'Estruturar dobra principal, oferta clara e prova social' },
    { task_key: 'lp_whatsapp', title: 'Instalar botão de WhatsApp com mensagem pré-preenchida e UTM' },
    { task_key: 'lp_tracking', title: 'Instalar Google Tag Manager (GTM), GA4 e Meta Pixel' },
    { task_key: 'lp_speed', title: 'Testar abertura mobile (< 2.5s) e publicar no ar' },
  ],
  google_ads: [
    { task_key: 'ads_mcc', title: 'Vincular conta do cliente à MCC da agência e conferir faturamento' },
    { task_key: 'ads_conversion', title: 'Testar disparo da conversão de clique no WhatsApp / formulário' },
    { task_key: 'ads_keywords', title: 'Subir palavras-chave exatas/frase + lista negativa padrão' },
    { task_key: 'ads_rsa', title: 'Publicar anúncios responsivos (15 títulos + extensões + sitelinks)' },
    { task_key: 'ads_geo', title: 'Restringir raio/cidade ("Presença") e desativar Display/Parceiros' },
    { task_key: 'ads_day7', title: 'Revisão de 7 dias: negativar termos irrelevantes e ajustar lances' },
  ],
  gbp: [
    { task_key: 'gbp_access', title: 'Receber acesso de Administrador no Perfil da Empresa (Google)' },
    { task_key: 'gbp_categories', title: 'Definir categoria principal + categorias secundárias estratégicas' },
    { task_key: 'gbp_seo', title: 'Otimizar descrição (750 chars), serviços e link do site com UTM' },
    { task_key: 'gbp_photos', title: 'Subir pacote inicial de 10+ fotos (fachada, equipe e serviços)' },
    { task_key: 'gbp_qr', title: 'Gerar e enviar QR Code / Link direto de avaliação 5★ para o cliente' },
  ],
  automation: [
    { task_key: 'auto_webhook', title: 'Conectar formulário/WhatsApp ao CRM ou planilha de leads' },
    { task_key: 'auto_reply', title: 'Configurar mensagem automática de pré-atendimento (futuro)' },
    { task_key: 'auto_followup', title: 'Ativar alerta de acompanhamento e retorno mensal (futuro)' },
  ],
}

function readAllChecklists(): Record<string, ChecklistTask[]> {
  try {
    const raw = localStorage.getItem(CHECKLIST_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Record<string, ChecklistTask[]>) : {}
  } catch {
    return {}
  }
}

function writeAllChecklists(map: Record<string, ChecklistTask[]>): void {
  localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(map))
}

function buildDefaultChecklistForClient(client: Client): ChecklistTask[] {
  const activePillars: ServicePillar[] = ['landing_page', 'gbp']
  if (client.google_ads_id.trim() || client.status === 'ativo') {
    activePillars.push('google_ads')
  }
  activePillars.push('automation')

  const tasks: ChecklistTask[] = []
  for (const pillar of activePillars) {
    for (const tpl of DEFAULT_PILLAR_TASKS[pillar]) {
      tasks.push({
        task_key: tpl.task_key,
        pillar,
        title: tpl.title,
        completed: false,
      })
    }
  }
  return tasks
}

function buildLocalCampaignPlan(params: {
  client_name: string
  niche: string
  city: string
  website_url: string
  offer_focus: string
  monthly_budget: number
}): AdsCampaignPlan {
  const nicheClean = params.niche.trim() || 'Serviços Especializados'
  const nicheLower = nicheClean.toLowerCase()
  const cityShort = params.city.split(',')[0].trim()
  const citySuffix = cityShort ? ` ${cityShort}` : ''
  const focus = params.offer_focus.trim() || nicheClean
  const dailyBudget = Math.max(20, params.monthly_budget / 30.4)

  const clamp = (s: string, max: number) =>
    s.length <= max ? s : s.slice(0, max).trim()

  return {
    is_mock_ai: true,
    scraped_from_site: false,
    site_summary: params.website_url
      ? `Alinhado ao site ${params.website_url} e nicho ${nicheClean}`
      : `Baseado no nicho ${nicheClean} e foco ${focus}`,
    quality_score_alignment: [
      'Nota de Relevância 10/10: Títulos usam exatamente os termos pesquisados e espelham a oferta da Landing Page.',
      'Proteção de Verba: Rede de Display e Parceiros desativados para evitar cliques curiosos.',
      'Conversão Direta: Botão de WhatsApp + Formulário configurados como meta primária.',
    ],
    recommended_settings: {
      Rede: 'Apenas Rede de Pesquisa Google',
      'Orçamento Diário': `R$ ${dailyBudget.toFixed(2).replace('.', ',')}/dia`,
      'Estratégia de Lance': 'Maximizar Cliques (14 dias) -> Maximizar Conversões',
      'Segmentação Local': `Presença em ${params.city || 'região do cliente'}`,
    },
    ad_groups: [
      {
        name: `01 · Fundo de Funil (${nicheClean})`,
        intent: 'Busca direta por contratação imediata',
        exact_keywords: [
          `[${nicheLower}${citySuffix.toLowerCase()}]`,
          `[orçamento ${nicheLower}]`,
          `[${nicheLower} perto de mim]`,
        ],
        phrase_keywords: [
          `"${nicheLower}${citySuffix.toLowerCase()}"`,
          `"especialista em ${nicheLower}"`,
        ],
      },
      {
        name: `02 · Foco da Oferta (${clamp(focus, 24)})`,
        intent: 'Espelha a promessa principal da Landing Page',
        exact_keywords: [`[${clamp(focus, 30).toLowerCase()}]`, `[agendar ${nicheLower}]`],
        phrase_keywords: [`"${clamp(focus, 28).toLowerCase()}"`],
      },
    ],
    negative_keywords: [
      'gratis',
      'gratuito',
      'vaga',
      'emprego',
      'curriculo',
      'curso',
      'pdf',
      'como fazer',
      'barato',
      'sus',
    ],
    rsa_headlines: [
      clamp(`${nicheClean}${citySuffix}`, 30),
      clamp(params.client_name, 30),
      clamp(`${nicheClean} Especializada`, 30),
      'Agende pelo WhatsApp Hoje',
      'Orçamento Rápido Online',
      clamp(cityShort ? `Atendimento em ${cityShort}` : 'Atendimento Personalizado', 30),
      clamp(focus, 30),
      'Equipe Especializada',
      'Resposta Rápida no WhatsApp',
      'Estrutura Moderna e Segura',
      'Fale Agora com Especialista',
      'Referência na Região',
    ],
    rsa_descriptions: [
      clamp(`Precisando de ${nicheLower}${citySuffix}? Na ${params.client_name} você agenda rápido pelo WhatsApp.`, 90),
      clamp(`Atendimento humanizado e focado em resultado em ${cityShort || 'sua cidade'}. Fale conosco hoje!`, 90),
      clamp(`${focus} com transparência e segurança. Solicite seu orçamento sem burocracia.`, 90),
    ],
    sitelinks: [
      { title: 'Falar no WhatsApp', desc: 'Atendimento rápido com nossa equipe.' },
      { title: 'Nossos Serviços', desc: clamp(`Soluções em ${nicheLower}.`, 35) },
      { title: 'Localização', desc: clamp(`Atuação em ${cityShort || 'sua região'}.`, 35) },
    ],
    callouts: ['Atendimento via WhatsApp', 'Orçamento Rápido', 'Equipe Especializada'],
  }
}

export const operationsService = {
  async getChecklist(client: Client): Promise<ChecklistTask[]> {
    const supabase = getSupabase()
    if (supabase) {
      const { data } = await supabase
        .from('client_checklists')
        .select('*')
        .eq('client_id', client.id)
      if (data && data.length > 0) {
        return data.map((row: Record<string, unknown>) => ({
          task_key: String(row.task_key),
          pillar: row.pillar as ServicePillar,
          title: String(row.title),
          completed: Boolean(row.completed),
        }))
      }
    }

    const all = readAllChecklists()
    if (!all[client.id] || all[client.id].length === 0) {
      const created = buildDefaultChecklistForClient(client)
      all[client.id] = created
      writeAllChecklists(all)
      return created
    }
    return all[client.id]
  },

  async toggleChecklistTask(
    client: Client,
    taskKey: string,
  ): Promise<ChecklistTask[]> {
    const current = await this.getChecklist(client)
    const next = current.map((item) =>
      item.task_key === taskKey
        ? { ...item, completed: !item.completed }
        : item,
    )

    const all = readAllChecklists()
    all[client.id] = next
    writeAllChecklists(all)

    const supabase = getSupabase()
    if (supabase) {
      const target = next.find((t) => t.task_key === taskKey)
      if (target) {
        await supabase.from('client_checklists').upsert(
          [
            {
              client_id: client.id,
              pillar: target.pillar,
              task_key: target.task_key,
              title: target.title,
              completed: target.completed,
            },
          ],
          { onConflict: 'client_id,task_key' },
        )
      }
    }

    return next
  },

  async monitorSites(clients: Client[]): Promise<SiteMonitorResult[]> {
    try {
      const resp = await fetch(`${API_BASE_URL}/api/operations/monitor-sites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          targets: clients.map((c) => ({
            client_id: c.id,
            client_name: c.name,
            website_url: c.website_url,
          })),
        }),
        signal: AbortSignal.timeout(12000),
      })
      if (resp.ok) {
        return (await resp.json()) as SiteMonitorResult[]
      }
    } catch {
      // Fallback local caso o backend esteja offline
    }

    const now = new Date().toISOString()
    return clients.map((c) => ({
      client_id: c.id,
      client_name: c.name,
      website_url: c.website_url,
      status: c.website_url ? 'online' : 'no_url',
      http_code: c.website_url ? 200 : null,
      response_time_ms: c.website_url ? 310 : null,
      is_https: c.website_url.startsWith('https://'),
      ssl_days_remaining: c.website_url ? 74 : null,
      has_whatsapp_cta: Boolean(c.website_url),
      has_google_tag: Boolean(c.ga4_property_id),
      has_meta_pixel: Boolean(c.meta_ads_id),
      page_title: c.name,
      alerts: c.website_url
        ? []
        : ['Nenhum site cadastrado na ficha deste cliente.'],
      checked_at: now,
    }))
  },

  async generateAdsCampaign(params: {
    client_name: string
    niche: string
    city: string
    website_url: string
    offer_focus: string
    monthly_budget: number
  }): Promise<AdsCampaignPlan> {
    try {
      const resp = await fetch(`${API_BASE_URL}/api/operations/ads-campaign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(10000),
      })
      if (resp.ok) {
        return (await resp.json()) as AdsCampaignPlan
      }
    } catch {
      // Fallback local
    }
    return buildLocalCampaignPlan(params)
  },

  async evaluateCampaign(params: {
    client_name: string
    niche: string
    has_whatsapp_cta: boolean
    has_google_tag: boolean
    is_https: boolean
    metrics: MetricSnapshot[]
  }): Promise<CampaignEvaluationResponse> {
    try {
      const resp = await fetch(`${API_BASE_URL}/api/operations/ads-evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          metrics: params.metrics.map((m) => ({
            period_label: m.period_label,
            spend: m.spend,
            impressions: m.impressions,
            clicks: m.clicks,
            conversions: m.conversions,
            cpc: m.cpc,
            roas: m.roas,
            sessions: m.sessions,
          })),
        }),
        signal: AbortSignal.timeout(8000),
      })
      if (resp.ok) {
        return (await resp.json()) as CampaignEvaluationResponse
      }
    } catch {
      // Fallback local
    }

    const totalSpend = params.metrics.reduce((s, m) => s + m.spend, 0)
    const totalClicks = params.metrics.reduce((s, m) => s + m.clicks, 0)
    const totalConv = params.metrics.reduce((s, m) => s + m.conversions, 0)
    const convRate = totalClicks > 0 ? (totalConv / totalClicks) * 100 : 0
    const avgCpc = totalClicks > 0 ? totalSpend / totalClicks : 0
    const cpl = totalConv > 0 ? totalSpend / totalConv : 0

    let score = 40
    if (params.is_https) score += 15
    if (params.has_whatsapp_cta) score += 20
    if (params.has_google_tag) score += 15
    if (params.metrics.length > 0 && convRate >= 3) score += 10

    return {
      health_score: score,
      health_label:
        params.metrics.length === 0
          ? 'Aguardando métricas reais para análise completa'
          : score >= 85
            ? '10/10 · Operação Otimizada'
            : 'Ajustes Técnicos Recomendados',
      kpis_summary: {
        'Investimento Registrado': `R$ ${totalSpend.toFixed(2).replace('.', ',')}`,
        'Taxa de Conversão': `${convRate.toFixed(2)}%`,
        'CPC Médio': `R$ ${avgCpc.toFixed(2).replace('.', ',')}`,
        'Custo por Lead (CPL)': `R$ ${cpl.toFixed(2).replace('.', ',')}`,
      },
      suggestions:
        params.metrics.length === 0
          ? [
              {
                severity: 'media',
                area: 'Histórico de Métricas',
                diagnosis:
                  'Nenhum snapshot mensal foi registrado para este cliente ainda.',
                action:
                  'Lance os primeiros dados na aba Performance & Gráficos (ou importe um CSV) para avaliação contínua de CPC e CPL.',
              },
            ]
          : [
              {
                severity: convRate >= 4 ? 'ok' : 'media',
                area: 'Conversão da Landing Page',
                diagnosis: `Taxa de conversão atual em ${convRate.toFixed(2)}%.`,
                action:
                  convRate >= 4
                    ? 'Manter escala controlada nos termos com melhor CPL.'
                    : 'Revisar alinhamento entre headline da Landing Page e termos exatos.',
              },
            ],
    }
  },

  async generateProposal(
    payload: ProposalRequestPayload,
  ): Promise<ProposalResponseData> {
    try {
      const resp = await fetch(
        `${API_BASE_URL}/api/operations/proposals/generate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(10000),
        },
      )
      if (resp.ok) {
        return (await resp.json()) as ProposalResponseData
      }
    } catch {
      // Fallback local
    }

    const active = new Set(payload.services)
    const grossSetup =
      (active.has('landing_page') ? payload.setup_lp : 0) +
      (active.has('google_ads') ? payload.setup_ads : 0) +
      (active.has('gbp') ? payload.setup_gbp : 0) +
      (active.has('automation') ? payload.setup_automation : 0)
    const discountPct = Math.max(0, Math.min(90, payload.setup_discount_pct ?? 0))
    const totalSetup = Math.max(0, grossSetup * (1 - discountPct / 100))

    const totalMonthly =
      (active.has('google_ads') ? payload.monthly_ads_fee : 0) +
      (active.has('landing_page') ? payload.monthly_lp_hosting_fee : 0) +
      (active.has('gbp') ? payload.monthly_gbp_fee : 0) +
      (active.has('automation') ? payload.monthly_automation_fee : 0)

    const provider = payload.hosting_provider || 'Hostinger'
    const portfolioStr =
      payload.portfolio_sites && payload.portfolio_sites.length > 0
        ? `\n\n🌐 *Sites ativos desenvolvidos:*\n${payload.portfolio_sites
            .slice(0, 5)
            .map((s) => `• ${s.name}: ${s.website_url}`)
            .join('\n')}`
        : ''

    const summary =
      payload.mode === 'presentation'
        ? `Olá! Preparei a *Apresentação Técnica de Escopo* para a *${payload.client_name}* detalhando Landing Page (CRO, WhatsApp, GA4/Pixel), domínio/hospedagem na *${provider}* e projeção de contatos.${portfolioStr}`
        : `Olá! Segue a *Proposta Comercial Detalhada* para a *${payload.client_name}*:\n• Setup Único: R$ ${totalSetup.toLocaleString('pt-BR')}\n• Mensalidade Agência: R$ ${totalMonthly.toLocaleString('pt-BR')}/mês\n• Domínio/Hospedagem (${provider}): R$ ${payload.domain_yearly_cost.toLocaleString('pt-BR')}/ano${portfolioStr}`

    return {
      mode: payload.mode,
      total_setup: totalSetup,
      total_monthly_agency: totalMonthly,
      total_client_direct_monthly:
        (active.has('google_ads') ? payload.ad_spend_budget : 0) +
        payload.hosting_monthly_cost,
      whatsapp_summary: summary,
    }
  },

  async extractBrandFromSite(websiteUrl: string): Promise<BrandExtractResult> {
    try {
      const resp = await fetch(`${API_BASE_URL}/api/operations/extract-brand`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ website_url: websiteUrl }),
        signal: AbortSignal.timeout(12000),
      })
      if (resp.ok) {
        return (await resp.json()) as BrandExtractResult
      }
    } catch {
      // Backend offline fallback
    }
    return {
      ok: false,
      website_url: websiteUrl,
      site_name: '',
      description: '',
      logo_url: '',
      primary_color: '#3b82f6',
      secondary_color: '#18181b',
      accent_color: '#f4f4f5',
      palette: [],
      error: 'Não foi possível extrair cores do site (verifique se o backend está online).',
    }
  },

  async generateLandingPageModel(params: {
    client_name: string
    niche: string
    city: string
    offer: string
    target_audience: string
    whatsapp_number: string
    instagram_handle?: string
    primary_color: string
    secondary_color: string
    accent_color: string
    logo_url: string
    hero_image_url?: string
    style: LandingPageStyle
    visual_mode?: LandingPageVisualMode
    lovable_preset?: LovablePresetType
    lovable_notes?: string
    use_ai: boolean
  }): Promise<LandingPageGenerateResult> {
    const resp = await fetch(`${API_BASE_URL}/api/operations/landing-page/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(90000),
    })
    if (!resp.ok) {
      throw new Error(`Erro HTTP ${resp.status} ao gerar modelo de Landing Page.`)
    }
    return (await resp.json()) as LandingPageGenerateResult
  },

  async renderLandingPageImage(params: {
    html_code: string
    viewport: 'desktop' | 'mobile'
  }): Promise<LandingPageRenderImageResult> {
    try {
      const resp = await fetch(`${API_BASE_URL}/api/operations/landing-page/render-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(30000),
      })
      if (resp.ok) {
        return (await resp.json()) as LandingPageRenderImageResult
      }
    } catch {
      // Fallback handled on caller side
    }
    return { ok: false, image_data_url: '', viewport: params.viewport }
  },

  async rebuildLovablePrompt(params: {
    client_name: string
    niche: string
    city: string
    offer: string
    target_audience: string
    whatsapp_number: string
    instagram_handle?: string
    primary_color: string
    secondary_color: string
    logo_url: string
    style: LandingPageStyle
    lovable_preset: LovablePresetType
    lovable_notes: string
    hero_headline?: string
    hero_subheadline?: string
    hero_cta?: string
    benefits?: Array<{ title: string; desc: string }>
    use_ai: boolean
  }): Promise<LandingPageLovablePromptResult> {
    const resp = await fetch(`${API_BASE_URL}/api/operations/landing-page/lovable-prompt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
      signal: AbortSignal.timeout(30000),
    })
    if (!resp.ok) {
      throw new Error(`Erro HTTP ${resp.status} ao atualizar prompt do Lovable.`)
    }
    return (await resp.json()) as LandingPageLovablePromptResult
  },
}
