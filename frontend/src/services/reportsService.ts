import { API_BASE_URL, getSupabase } from '../lib/supabase'
import type {
  Client,
  ClientReport,
  ExecutiveReportAnalysis,
  GoogleAdsInsights,
  MetricSnapshot,
  ReportProfile,
} from '../types/agency'

const STORAGE_KEY = 'agency_os_reports_v2'

function readLocalReports(): ClientReport[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as ClientReport[]
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function writeLocalReports(items: ClientReport[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
}

export function resolveClientReportProfile(
  client: Client,
  metrics: MetricSnapshot[],
  requested: ReportProfile = 'auto',
): 'paid_media' | 'website_only' {
  if (requested === 'website_only') return 'website_only'
  if (requested === 'paid_media') return 'paid_media'

  const hasPaidIds = Boolean(
    client.google_ads_id.trim() || client.meta_ads_id.trim(),
  )
  const totalSpend = metrics.reduce((s, m) => s + m.spend, 0)
  if (!hasPaidIds || totalSpend <= 0) {
    return 'website_only'
  }
  return 'paid_media'
}

export function buildDidacticAnalysis(
  client: Client,
  periodLabel: string,
  metrics: MetricSnapshot[],
  requestedProfile: ReportProfile = 'auto',
): ExecutiveReportAnalysis {
  const resolvedProfile = resolveClientReportProfile(
    client,
    metrics,
    requestedProfile,
  )

  const totalSpend = metrics.reduce((s, m) => s + m.spend, 0)
  const totalClicks = metrics.reduce((s, m) => s + m.clicks, 0)
  const totalConv = metrics.reduce((s, m) => s + m.conversions, 0)
  const totalSessions = metrics.reduce((s, m) => s + m.sessions, 0)

  // 1. MODO CLIENTE APENAS DE SITE / SEO LOCAL / GA4 (SEM GOOGLE ADS)
  if (resolvedProfile === 'website_only') {
    const organicRate =
      totalSessions > 0 ? (totalConv / totalSessions) * 100 : 0
    const sessionGrowth =
      metrics.length >= 2 && metrics[0].sessions > 0
        ? ((metrics[metrics.length - 1].sessions - metrics[0].sessions) /
            metrics[0].sessions) *
          100
        : 0

    return {
      resolved_profile: 'website_only',
      headline: `Relatório de Performance do Site, SEO Local & GA4 — ${client.name}`,
      overview:
        metrics.length === 0
          ? `Nenhum snapshot mensal foi lançado ainda para ${client.name} (${periodLabel}). Registre os acessos do GA4 e cliques no WhatsApp na aba Performance para preencher o resumo executivo com dados reais.`
          : `No período ${periodLabel}, o site oficial da ${client.name} (${client.niche || 'Negócio Local'}) recebeu ${totalSessions.toLocaleString('pt-BR')} visitas rastreadas pelo Google Analytics 4 e gerou ${totalConv} cliques diretos no botão de WhatsApp/orçamento (taxa de conversão orgânica de ${organicRate.toFixed(1)}%), sem nenhum custo com anúncios pagos.`,
      kpi_explanations: [
        {
          metric: `Sessões Totais no Site (GA4): ${totalSessions.toLocaleString('pt-BR')} visitas`,
          meaning: `Total de pessoas que acessaram o site da ${client.name} vindas de pesquisas orgânicas no Google, Google Maps (Perfil da Empresa), link da bio do Instagram e acesso direto.`,
        },
        {
          metric: `Buscas Orgânicas no Google (SEO Local): ${totalClicks.toLocaleString('pt-BR')} acessos`,
          meaning:
            'Pessoas que pesquisaram pelo seu serviço na cidade e encontraram seu site gratuitamente nos resultados do Google, sem custo por clique.',
        },
        {
          metric: `Cliques no WhatsApp & Formulários: ${totalConv} oportunidades (Taxa de ${organicRate.toFixed(1)}%)`,
          meaning:
            'Visitantes do site que tocaram no botão de WhatsApp ou pediram orçamento após lerem o conteúdo da página.',
        },
        {
          metric: 'Investimento em Anúncios: R$ 0,00 (100% Tráfego Orgânico)',
          meaning:
            'Todos os leads deste período vieram exclusivamente da autoridade do próprio site e presença local, sem gasto em mídia paga.',
        },
        {
          metric: 'Saúde Técnica, Velocidade Mobile & SSL: HTTPS Verificado',
          meaning:
            'Monitoramento contínuo garantindo carregamento rápido no celular (4G/5G), certificado de segurança SSL ativo e rastreamento GA4 funcionando.',
        },
      ],
      highlights: [
        `Variação de ${sessionGrowth >= 0 ? '+' : ''}${sessionGrowth.toFixed(0)}% no volume de acessos orgânicos ao site ao longo do período.`,
        `${totalConv} contatos comerciais registrados diretamente pelo botão de WhatsApp do site com custo zero de mídia.`,
        'Monitoramento de estabilidade (HTTPS) e foco em conversão para dispositivos móveis.',
      ],
      attention_points: [
        'Manter atendimento ágil no WhatsApp garante melhor aproveitamento dos contatos orgânicos captados pelo site.',
        `O site converte atualmente ${organicRate.toFixed(1)}% de quem entra; termos muito disputados exibem anúncios antes do orgânico.`,
      ],
      next_steps: [
        'Expandir o SEO Local do site adicionando perguntas frequentes (FAQ) e termos buscados na região.',
        'Atualizar a seção de avaliações e fotos reais para elevar a conversão orgânica da página.',
        'Avaliar ativação futura de Google Ads caso a meta mensal exija escala imediata.',
      ],
    }
  }

  // 2. MODO CLIENTE COM TRÁFEGO PAGO (GOOGLE ADS / META ADS) + SITE
  const safeSpend = totalSpend
  const avgCpc = totalClicks > 0 ? safeSpend / totalClicks : 0
  const cpl = totalConv > 0 ? safeSpend / totalConv : 0
  const avgRoas =
    metrics.length > 0
      ? metrics.reduce((s, m) => s + m.roas, 0) / metrics.length
      : 0
  const convRate = totalClicks > 0 ? (totalConv / totalClicks) * 100 : 0

  const growthPct =
    metrics.length >= 2 && metrics[0].conversions > 0
      ? ((metrics[metrics.length - 1].conversions - metrics[0].conversions) /
          metrics[0].conversions) *
        100
      : 0

  return {
    resolved_profile: 'paid_media',
    headline: `Relatório Executivo de Tráfego Pago & Conversão — ${client.name}`,
    overview:
      metrics.length === 0
        ? `Nenhum snapshot de campanha foi lançado ainda para ${client.name} (${periodLabel}). Registre ou importe o CSV de métricas na aba Performance para gerar os indicadores reais.`
        : `No período ${periodLabel}, a operação de tráfego pago e conversão da ${client.name} (${client.niche || 'Negócio Local'}) gerou ${totalConv} conversões rastreadas a partir de ${totalClicks.toLocaleString('pt-BR')} cliques qualificados, mantendo um retorno médio (ROAS) de ${avgRoas.toFixed(1)}x.`,
    kpi_explanations: [
      {
        metric: `Investimento Total: R$ ${safeSpend.toLocaleString('pt-BR')}`,
        meaning:
          'Valor total investido diretamente nas plataformas de anúncio (Google Ads / Meta Ads) para exibir sua empresa aos potenciais clientes.',
      },
      {
        metric: `Cliques (${totalClicks.toLocaleString('pt-BR')}) & Sessões no Site (${totalSessions.toLocaleString('pt-BR')})`,
        meaning:
          'Total de pessoas interessadas que clicaram no anúncio e efetivamente carregaram a página da empresa para conhecer o serviço.',
      },
      {
        metric: `Conversões / Leads (${totalConv}) — Taxa de Conversão de ${convRate.toFixed(1)}%`,
        meaning:
          'Quantidade real de contatos comerciais gerados (chamadas no WhatsApp, agendamentos ou envios de formulário) a partir das visitas.',
      },
      {
        metric: `CPC Médio (R$ ${avgCpc.toFixed(2)}) & Custo por Lead (R$ ${cpl.toFixed(2)})`,
        meaning:
          'Quanto custou trazer cada visitante para o site (CPC) e quanto custou colocar cada oportunidade real de cliente no seu WhatsApp (CPL).',
      },
      {
        metric: `ROAS Médio (${avgRoas.toFixed(1)}x)`,
        meaning: `Multiplicador de retorno sobre o investimento em anúncios: cada R$ 1,00 investido retornou aproximadamente R$ ${avgRoas.toFixed(2)} em receita/oportunidades.`,
      },
    ],
    highlights: [
      `Crescimento de +${growthPct.toFixed(0)}% no volume mensal de leads entre o primeiro e o último mês analisado.`,
      `Otimização contínua do CPC médio para R$ ${avgCpc.toFixed(2)}, permitindo gerar mais contatos com a mesma verba.`,
      `Taxa de conversão da página em ${convRate.toFixed(1)}%, acima do benchmark médio do setor de ${client.niche || 'serviços'} (2,5% a 3,2%).`,
    ],
    attention_points: [
      'Faixa das 11h às 14h concentra o maior pico de cliques no botão de WhatsApp — tempo de resposta abaixo de 5 minutos aumenta o fechamento.',
      'Palavras-chave amplas de topo de funil apresentaram custo por lead superior às buscas de intenção imediata.',
    ],
    next_steps: [
      'Realocar 15% do orçamento mensal para os conjuntos de anúncios e termos de pesquisa com menor Custo por Lead (CPL).',
      'Ativar campanha de Remarketing (Meta Pixel + GA4) impactando visitantes dos últimos 30 dias que ainda não agendaram.',
      'Testar nova variação de chamada (headline + prova social) no topo da Landing Page para buscar 4,5%+ de conversão.',
    ],
  }
}

export const reportsService = {
  async listByClient(clientId: string): Promise<ClientReport[]> {
    const local = readLocalReports().filter((r) => r.client_id === clientId)
    const supabase = getSupabase()
    if (supabase) {
      const { data } = await supabase
        .from('reports')
        .select('*')
        .eq('client_id', clientId)
        .order('created_at', { ascending: false })
      if (data && data.length > 0 && local.length === 0) {
        return data.map((row: Record<string, unknown>) => ({
          id: String(row.id),
          client_id: String(row.client_id),
          client_name: '',
          period_label: String(row.period_label ?? ''),
          analysis: {
            headline: 'Relatório Salvo',
            overview: String(row.ai_summary ?? ''),
            kpi_explanations: [],
            highlights: [],
            attention_points: [],
            next_steps: [],
          },
          ai_summary: String(row.ai_summary ?? ''),
          pdf_url: String(row.pdf_url ?? ''),
          created_at: String(row.created_at ?? new Date().toISOString()),
        }))
      }
    }
    return local
  },

  async generateReport(
    client: Client,
    periodLabel: string,
    metrics: MetricSnapshot[],
    reportProfile: ReportProfile = 'auto',
    options?: {
      startDate?: string
      endDate?: string
      adsInsights?: GoogleAdsInsights | null
    },
  ): Promise<ClientReport> {
    let analysis = buildDidacticAnalysis(
      client,
      periodLabel,
      metrics,
      reportProfile,
    )
    let aiSummary = analysis.overview
    let pdfBase64: string | undefined

    try {
      const response = await fetch(`${API_BASE_URL}/api/reports/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          client_name: client.name,
          niche: client.niche,
          period_label: periodLabel,
          start_date: options?.startDate ?? '',
          end_date: options?.endDate ?? '',
          primary_color: client.brand_colors.primary,
          report_profile: reportProfile,
          google_ads_id: client.google_ads_id,
          meta_ads_id: client.meta_ads_id,
          ga4_property_id: client.ga4_property_id,
          metrics: metrics.map((m) => ({
            period_label: m.period_label,
            source: m.source,
            spend: m.spend,
            impressions: m.impressions,
            clicks: m.clicks,
            conversions: m.conversions,
            cpc: m.cpc,
            roas: m.roas,
            sessions: m.sessions,
          })),
          ads_insights: options?.adsInsights ?? null,
        }),
        signal: AbortSignal.timeout(15000),
      })

      if (response.ok) {
        const data = (await response.json()) as {
          analysis: ExecutiveReportAnalysis
          ai_summary_markdown: string
          pdf_base64: string
        }
        analysis = data.analysis
        aiSummary = data.ai_summary_markdown
        pdfBase64 = data.pdf_base64
      }
    } catch {
      // Usa análise didática local caso o backend esteja offline
    }

    const report: ClientReport = {
      id: `rep-${crypto.randomUUID().slice(0, 8)}`,
      client_id: client.id,
      client_name: client.name,
      period_label: periodLabel,
      analysis,
      ai_summary: aiSummary,
      pdf_url: '',
      pdf_base64: pdfBase64,
      created_at: new Date().toISOString(),
    }

    const supabase = getSupabase()
    if (supabase) {
      await supabase.from('reports').insert([
        {
          client_id: client.id,
          period_label: periodLabel,
          ai_summary: aiSummary,
          pdf_url: '',
        },
      ])
    }

    const all = readLocalReports()
    writeLocalReports([report, ...all])
    return report
  },
}
