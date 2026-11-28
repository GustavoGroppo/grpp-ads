import {
  Bot,
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Layers,
  MapPin,
  Megaphone,
  Printer,
  RotateCcw,
  Server,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatBRL, formatBRLDetailed } from '../../lib/formatters'
import { operationsService } from '../../services/operationsService'
import type {
  Client,
  PortfolioSiteItem,
  ProposalMode,
  ProposalResponseData,
  Prospect,
  ServicePillar,
} from '../../types/agency'

interface PricingProposalModuleProps {
  clients: Client[]
  prospects: Prospect[]
}

interface PillarDetail {
  id: ServicePillar
  label: string
  tagline: string
  accent: string
  setupMax: number
  monthlyMax: number
  setupLabel: string
  monthlyLabel: string
  setupQuickValues: number[]
  monthlyQuickValues: number[]
  topics: Array<{ title: string; detail: string }>
}

const SERVICE_OPTIONS: PillarDetail[] = [
  {
    id: 'landing_page',
    label: 'Site / Landing Page Pro',
    tagline: 'Página exclusiva focada em conversão no WhatsApp + Hostinger + Tags',
    accent: '#3b82f6',
    setupMax: 5000,
    monthlyMax: 800,
    setupLabel: 'Criação Completa do Site (Setup)',
    monthlyLabel: 'Manutenção / Suporte / SSL Site',
    setupQuickValues: [0, 800, 1200, 1800, 2500],
    monthlyQuickValues: [0, 100, 150, 250],
    topics: [
      {
        title: 'Arquitetura CRO & Copy Persuasiva',
        detail:
          'Estrutura desenhada para explicar o serviço em 3 segundos na dobra principal, quebrar objeções e guiar o visitante até o contato.',
      },
      {
        title: 'Design Exclusivo + Vitrine Instagram & Prova Social',
        detail:
          'Visual alinhado com a paleta e logotipo da empresa, com seções de avaliações reais do Google, diferenciais e dúvidas frequentes (FAQ).',
      },
      {
        title: 'Botão Flutuante de WhatsApp Inteligente',
        detail:
          'Botão sempre acessível na tela com mensagem pré-preenchida e parâmetros UTM para identificar de qual anúncio ou busca o cliente veio.',
      },
      {
        title: 'Velocidade Mobile (< 2s) & Certificado SSL (HTTPS)',
        detail:
          'Carregamento ultrarrápido no 4G/5G do celular com cadeado de segurança HTTPS ativo e layout 100% responsivo.',
      },
      {
        title: 'Rastreamento Profissional (GTM, GA4 & Meta Pixel)',
        detail:
          'Instalação do Google Tag Manager, Google Analytics 4, eventos de conversão do Google Ads e Meta Pixel para mensuração exata de leads.',
      },
      {
        title: 'Domínio & Hospedagem na Hostinger',
        detail:
          'Compra e apontamento completo de DNS do domínio (.com.br/.com) e hospedagem na Hostinger em nome e titularidade 100% do cliente.',
      },
    ],
  },
  {
    id: 'google_ads',
    label: 'Google Ads (Rede de Pesquisa)',
    tagline: 'Campanhas 10/10 exibidas na hora exata em que o cliente pesquisa',
    accent: '#10b981',
    setupMax: 2500,
    monthlyMax: 4000,
    setupLabel: 'Setup & Estruturação Ads',
    monthlyLabel: 'Gestão Mensal Google Ads',
    setupQuickValues: [0, 400, 700, 1000],
    monthlyQuickValues: [0, 600, 1000, 1500, 2000],
    topics: [
      {
        title: 'Pesquisa de Intenção Imediata (Fundo de Funil)',
        detail:
          'Segmentação cirúrgica para pessoas que já estão buscando contratar o seu serviço na cidade ou raio escolhido.',
      },
      {
        title: 'Lista de Palavras Negativas Anti-Desperdício',
        detail:
          'Bloqueio contínuo de buscas irrelevantes ("grátis", "vaga", "curso", "PDF") desde o primeiro dia para proteger cada real da verba.',
      },
      {
        title: 'Rastreamento de Cliques no WhatsApp + Relatório Didático',
        detail:
          'Otimização semanal de lances, dispositivos e horários de pico + relatório explicativo de cliques, CPL e demografia.',
      },
    ],
  },
  {
    id: 'gbp',
    label: 'Google Meu Negócio (Maps)',
    tagline: 'Ranqueamento orgânico no Google Maps & sistema de avaliações 5★',
    accent: '#f59e0b',
    setupMax: 2000,
    monthlyMax: 1500,
    setupLabel: 'Otimização Inicial GBP',
    monthlyLabel: 'Gestão Mensal GBP',
    setupQuickValues: [0, 350, 600, 900],
    monthlyQuickValues: [0, 250, 400, 600],
    topics: [
      {
        title: 'SEO Local & Categorias Estratégicas',
        detail:
          'Configuração completa de categoria principal, secundárias, descrição otimizada (750 chars), catálogo de serviços e link com UTM.',
      },
      {
        title: 'Kit Link Direto & QR Code de Avaliações 5★',
        detail:
          'Arte e link direto para o cliente receber avaliações novas toda semana no balcão/pós-venda, subindo sua nota no Google Maps.',
      },
      {
        title: 'Postagens & Gestão de Reputação',
        detail:
          'Calendário periódico de novidades no perfil, respostas estratégicas a avaliações e monitoramento de concorrentes.',
      },
    ],
  },
  {
    id: 'automation',
    label: 'Automação & CRM',
    tagline: 'Recepção automática de leads no WhatsApp e registro em CRM',
    accent: '#8b5cf6',
    setupMax: 3500,
    monthlyMax: 1500,
    setupLabel: 'Implantação Fluxos CRM',
    monthlyLabel: 'Suporte Automação',
    setupQuickValues: [0, 500, 900, 1500],
    monthlyQuickValues: [0, 200, 350, 500],
    topics: [
      {
        title: 'Integração Instantânea Site -> CRM / Planilha',
        detail:
          'Todos os contatos capturados na página caem automaticamente organizados com nome, telefone e serviço desejado.',
      },
      {
        title: 'Boas-Vindas Automáticas no WhatsApp',
        detail:
          'Triagem inicial rápida para que nenhum interessado fique sem resposta mesmo fora do horário comercial.',
      },
    ],
  },
]

const PRESET_PACKAGES = [
  {
    id: 'zerado',
    name: 'Começar do Zero (R$ 0)',
    tag: 'Valores Zerados',
    services: ['landing_page', 'google_ads', 'gbp'] as ServicePillar[],
    setupLp: 0,
    setupAds: 0,
    setupGbp: 0,
    setupAutomation: 0,
    monthlyAdsFee: 0,
    monthlyLpHostingFee: 0,
    monthlyGbpFee: 0,
    monthlyAutomationFee: 0,
    adSpendBudget: 0,
  },
  {
    id: 'presenca',
    name: 'Presença Local',
    tag: 'Site + Google Maps',
    services: ['landing_page', 'gbp'] as ServicePillar[],
    setupLp: 1500,
    setupAds: 0,
    setupGbp: 500,
    setupAutomation: 0,
    monthlyAdsFee: 0,
    monthlyLpHostingFee: 150,
    monthlyGbpFee: 350,
    monthlyAutomationFee: 0,
    adSpendBudget: 0,
  },
  {
    id: 'tracao',
    name: 'Tração Comercial',
    tag: 'Site + Google Ads',
    services: ['landing_page', 'google_ads'] as ServicePillar[],
    setupLp: 1800,
    setupAds: 700,
    setupGbp: 0,
    setupAutomation: 0,
    monthlyAdsFee: 1500,
    monthlyLpHostingFee: 180,
    monthlyGbpFee: 0,
    monthlyAutomationFee: 0,
    adSpendBudget: 1500,
  },
  {
    id: 'escala360',
    name: 'Escala 360°',
    tag: 'Ecossistema Completo',
    services: ['landing_page', 'google_ads', 'gbp', 'automation'] as ServicePillar[],
    setupLp: 2200,
    setupAds: 800,
    setupGbp: 600,
    setupAutomation: 900,
    monthlyAdsFee: 1800,
    monthlyLpHostingFee: 200,
    monthlyGbpFee: 450,
    monthlyAutomationFee: 350,
    adSpendBudget: 2500,
  },
]

function PillarIcon({ id }: { id: ServicePillar }) {
  if (id === 'landing_page') return <Globe className="h-4 w-4 text-blue-400" />
  if (id === 'google_ads') return <Megaphone className="h-4 w-4 text-emerald-400" />
  if (id === 'gbp') return <MapPin className="h-4 w-4 text-amber-400" />
  return <Bot className="h-4 w-4 text-violet-400" />
}

export function PricingProposalModule({ clients, prospects }: PricingProposalModuleProps) {
  const [clientName, setClientName] = useState(
    prospects[0]?.company_name || '',
  )
  const [niche, setNiche] = useState(prospects[0]?.niche || '')
  const [city, setCity] = useState(prospects[0]?.city || '')
  const [activePreset, setActivePreset] = useState<string>('zerado')
  const [services, setServices] = useState<ServicePillar[]>([
    'landing_page',
    'google_ads',
    'gbp',
  ])
  const [mode, setMode] = useState<ProposalMode>('commercial')

  // Setup único (inicia tudo em ZERO)
  const [setupLp, setSetupLp] = useState(0)
  const [setupAds, setSetupAds] = useState(0)
  const [setupGbp, setSetupGbp] = useState(0)
  const [setupAutomation, setSetupAutomation] = useState(0)
  const [setupDiscountPct, setSetupDiscountPct] = useState(0)

  // Mensalidade recorrente agência (inicia tudo em ZERO)
  const [monthlyAdsFee, setMonthlyAdsFee] = useState(0)
  const [monthlyLpHostingFee, setMonthlyLpHostingFee] = useState(0)
  const [monthlyGbpFee, setMonthlyGbpFee] = useState(0)
  const [monthlyAutomationFee, setMonthlyAutomationFee] = useState(0)

  // Custos diretos pagos pelo cliente (Hostinger & Google Ads) - iniciam em ZERO
  const [adSpendBudget, setAdSpendBudget] = useState(0)
  const [domainYearlyCost, setDomainYearlyCost] = useState(0)
  const [hostingMonthlyCost, setHostingMonthlyCost] = useState(0)
  const [hostingProvider, setHostingProvider] = useState('Hostinger')

  // Margem interna solo-founder
  const [taxRatePct, setTaxRatePct] = useState(6)
  const [internalToolCost, setInternalToolCost] = useState(0)
  const [internalHoursPerMonth, setInternalHoursPerMonth] = useState(0)

  // Simulador de ROI para reunião (verba e ticket zerados inicialmente)
  const [estimatedCpc, setEstimatedCpc] = useState(2.2)
  const [lpConversionRate, setLpConversionRate] = useState(8)
  const [closeRate, setCloseRate] = useState(20)
  const [avgTicket, setAvgTicket] = useState(0)

  // Condições
  const [validityDays, setValidityDays] = useState(7)
  const [contractMonths, setContractMonths] = useState(3)
  const [paymentTerms, setPaymentTerms] = useState(
    'Setup 50% na aprovação + 50% na entrega. Mensalidade via Pix ou Boleto todo dia 10.',
  )

  // Portfólio de sites de clientes ativos
  const [excludedPortfolioIds, setExcludedPortfolioIds] = useState<string[]>([])

  const [generated, setGenerated] = useState<ProposalResponseData | null>(null)
  const [generating, setGenerating] = useState(false)
  const [copiedWa, setCopiedWa] = useState(false)

  const activeSet = useMemo(() => new Set(services), [services])

  const activePortfolioClients = useMemo(
    () =>
      clients.filter(
        (c) => c.status === 'ativo' && Boolean(c.website_url && c.website_url.trim()),
      ),
    [clients],
  )

  const selectedPortfolioSites = useMemo<PortfolioSiteItem[]>(() => {
    const excluded = new Set(excludedPortfolioIds)
    return activePortfolioClients
      .filter((c) => !excluded.has(c.id))
      .map((c) => ({
        name: c.name,
        niche: c.niche || 'Negócio Local',
        website_url: c.website_url.startsWith('http')
          ? c.website_url
          : `https://${c.website_url}`,
      }))
  }, [activePortfolioClients, excludedPortfolioIds])

  const togglePortfolioClient = (clientId: string) => {
    setExcludedPortfolioIds((prev) =>
      prev.includes(clientId)
        ? prev.filter((id) => id !== clientId)
        : [...prev, clientId],
    )
  }

  const getPillarValues = (id: ServicePillar) => {
    if (id === 'landing_page') {
      return {
        setup: setupLp,
        setSetup: setSetupLp,
        monthly: monthlyLpHostingFee,
        setMonthly: setMonthlyLpHostingFee,
      }
    }
    if (id === 'google_ads') {
      return {
        setup: setupAds,
        setSetup: setSetupAds,
        monthly: monthlyAdsFee,
        setMonthly: setMonthlyAdsFee,
      }
    }
    if (id === 'gbp') {
      return {
        setup: setupGbp,
        setSetup: setSetupGbp,
        monthly: monthlyGbpFee,
        setMonthly: setMonthlyGbpFee,
      }
    }
    return {
      setup: setupAutomation,
      setSetup: setSetupAutomation,
      monthly: monthlyAutomationFee,
      setMonthly: setMonthlyAutomationFee,
    }
  }

  const totals = useMemo(() => {
    const grossSetup =
      (activeSet.has('landing_page') ? setupLp : 0) +
      (activeSet.has('google_ads') ? setupAds : 0) +
      (activeSet.has('gbp') ? setupGbp : 0) +
      (activeSet.has('automation') ? setupAutomation : 0)

    const discountAmount = (grossSetup * setupDiscountPct) / 100
    const totalSetup = Math.max(0, grossSetup - discountAmount)

    const totalMonthlyAgency =
      (activeSet.has('google_ads') ? monthlyAdsFee : 0) +
      (activeSet.has('landing_page') ? monthlyLpHostingFee : 0) +
      (activeSet.has('gbp') ? monthlyGbpFee : 0) +
      (activeSet.has('automation') ? monthlyAutomationFee : 0)

    const totalDirectMonthly =
      (activeSet.has('google_ads') ? adSpendBudget : 0) + hostingMonthlyCost

    const firstMonthTotalClient =
      totalSetup + totalMonthlyAgency + totalDirectMonthly + domainYearlyCost

    const ongoingMonthlyClient = totalMonthlyAgency + totalDirectMonthly

    const taxes = (totalMonthlyAgency * taxRatePct) / 100
    const netMonthlyProfit = Math.max(
      0,
      totalMonthlyAgency - taxes - internalToolCost,
    )
    const marginPct =
      totalMonthlyAgency > 0
        ? Math.round((netMonthlyProfit / totalMonthlyAgency) * 100)
        : 0
    const hourlyRate =
      internalHoursPerMonth > 0 ? netMonthlyProfit / internalHoursPerMonth : 0

    const clicks =
      activeSet.has('google_ads') && estimatedCpc > 0 && adSpendBudget > 0
        ? Math.round(adSpendBudget / estimatedCpc)
        : 0
    const leads = clicks > 0 ? Math.round((clicks * lpConversionRate) / 100) : 0
    const sales = leads > 0 ? Math.round((leads * closeRate) / 100) : 0
    const revenue = sales * avgTicket
    const roiMultiple =
      ongoingMonthlyClient > 0 ? revenue / ongoingMonthlyClient : 0
    const paybackDays =
      revenue > 0 && firstMonthTotalClient > 0
        ? Math.max(3, Math.round((firstMonthTotalClient / revenue) * 30))
        : 0

    const pieData = [
      { name: 'Fee Agência (MRR)', value: totalMonthlyAgency, color: '#3b82f6' },
      {
        name: 'Verba Google Ads',
        value: activeSet.has('google_ads') ? adSpendBudget : 0,
        color: '#10b981',
      },
      { name: `Infra ${hostingProvider}`, value: hostingMonthlyCost, color: '#f59e0b' },
    ].filter((d) => d.value > 0)

    return {
      grossSetup,
      discountAmount,
      totalSetup,
      totalMonthlyAgency,
      totalDirectMonthly,
      firstMonthTotalClient,
      ongoingMonthlyClient,
      netMonthlyProfit,
      marginPct,
      hourlyRate,
      clicks,
      leads,
      sales,
      revenue,
      roiMultiple,
      paybackDays,
      pieData,
    }
  }, [
    activeSet,
    setupLp,
    setupAds,
    setupGbp,
    setupAutomation,
    setupDiscountPct,
    monthlyAdsFee,
    monthlyLpHostingFee,
    monthlyGbpFee,
    monthlyAutomationFee,
    adSpendBudget,
    hostingMonthlyCost,
    hostingProvider,
    domainYearlyCost,
    taxRatePct,
    internalToolCost,
    internalHoursPerMonth,
    estimatedCpc,
    lpConversionRate,
    closeRate,
    avgTicket,
  ])

  const applyPreset = (presetId: string) => {
    const preset = PRESET_PACKAGES.find((p) => p.id === presetId)
    if (!preset) return
    setActivePreset(preset.id)
    setServices(preset.services)
    setSetupLp(preset.setupLp)
    setSetupAds(preset.setupAds)
    setSetupGbp(preset.setupGbp)
    setSetupAutomation(preset.setupAutomation)
    setMonthlyAdsFee(preset.monthlyAdsFee)
    setMonthlyLpHostingFee(preset.monthlyLpHostingFee)
    setMonthlyGbpFee(preset.monthlyGbpFee)
    setMonthlyAutomationFee(preset.monthlyAutomationFee)
    setAdSpendBudget(preset.adSpendBudget)
    setSetupDiscountPct(0)
  }

  const resetAllZero = () => {
    setActivePreset('zerado')
    setSetupLp(0)
    setSetupAds(0)
    setSetupGbp(0)
    setSetupAutomation(0)
    setSetupDiscountPct(0)
    setMonthlyAdsFee(0)
    setMonthlyLpHostingFee(0)
    setMonthlyGbpFee(0)
    setMonthlyAutomationFee(0)
    setAdSpendBudget(0)
    setDomainYearlyCost(0)
    setHostingMonthlyCost(0)
    setAvgTicket(0)
  }

  const toggleService = (id: ServicePillar) => {
    setActivePreset('custom')
    setServices((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((s) => s !== id)
          : prev
        : [...prev, id],
    )
  }

  const handleSelectProspect = (prospectId: string) => {
    const found = prospects.find((p) => p.id === prospectId)
    if (!found) return
    setClientName(found.company_name)
    setNiche(found.niche || 'Negócio Local')
    setCity(found.city || '')
  }

  const handleGenerateProposal = async (targetMode: ProposalMode) => {
    setMode(targetMode)
    setGenerating(true)
    try {
      const resp = await operationsService.generateProposal({
        client_name: clientName || 'Cliente',
        niche: niche || 'Negócio Local',
        city,
        mode: targetMode,
        services,
        primary_color: '#3b82f6',
        setup_lp: setupLp,
        setup_ads: setupAds,
        setup_gbp: setupGbp,
        setup_automation: setupAutomation,
        setup_discount_pct: setupDiscountPct,
        monthly_ads_fee: monthlyAdsFee,
        monthly_lp_hosting_fee: monthlyLpHostingFee,
        monthly_gbp_fee: monthlyGbpFee,
        monthly_automation_fee: monthlyAutomationFee,
        ad_spend_budget: adSpendBudget,
        domain_yearly_cost: domainYearlyCost,
        hosting_monthly_cost: hostingMonthlyCost,
        hosting_provider: hostingProvider,
        contract_months: contractMonths,
        portfolio_sites: selectedPortfolioSites,
        estimated_clicks: totals.clicks,
        estimated_leads: totals.leads,
        estimated_sales: totals.sales,
        estimated_revenue: totals.revenue,
        validity_days: validityDays,
        payment_terms: paymentTerms,
      })
      setGenerated(resp)
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadPdf = () => {
    if (generated?.pdf_base64) {
      const bin = atob(generated.pdf_base64)
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      const blob = new Blob([bytes], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      const slug = (clientName || 'cliente').toLowerCase().replace(/[^a-z0-9]+/g, '-')
      a.href = url
      a.download = `${mode === 'presentation' ? 'apresentacao' : 'proposta'}-${slug}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      return
    }
    window.print()
  }

  const handleCopyWhatsapp = async () => {
    const portfolioStr =
      selectedPortfolioSites.length > 0
        ? `\n\n🌐 *Alguns sites ativos desenvolvidos:*\n${selectedPortfolioSites
            .slice(0, 5)
            .map((s) => `• ${s.name}: ${s.website_url}`)
            .join('\n')}`
        : ''
    const fallbackText =
      mode === 'presentation'
        ? `Olá! Preparei a *Apresentação Técnica & Escopo Completo* para a *${clientName || 'sua empresa'}* explicando tudo o que vai incluso no site, domínio/hospedagem na *${hostingProvider}* e cronograma de entrega.${portfolioStr}`
        : `Olá! Segue a *Proposta Comercial Detalhada* para a *${clientName || 'sua empresa'}*:\n• Setup Único: ${formatBRL(totals.totalSetup)}\n• Mensalidade Agência: ${formatBRL(totals.totalMonthlyAgency)}/mês\n• Verba Google Ads: ${formatBRL(adSpendBudget)}/mês\n• Domínio/Hospedagem (${hostingProvider}): ${formatBRL(domainYearlyCost)}/ano${portfolioStr}`
    const text = generated?.whatsapp_summary || fallbackText
    await navigator.clipboard.writeText(text)
    setCopiedWa(true)
    setTimeout(() => setCopiedWa(false), 1800)
  }

  const totalInvestmentBreakdown =
    totals.totalSetup + totals.totalMonthlyAgency + totals.totalDirectMonthly

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Calculadora Visual &amp; Proposta Comercial Explicativa
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Inicie tudo em R$ 0, monte o investimento visualmente por pilar, anexe sites do seu portfólio ativo e gere a proposta em tópicos claros.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={resetAllZero}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5 text-zinc-400" />
            Zerar Tudo (R$ 0)
          </button>

          <button
            type="button"
            onClick={() => handleGenerateProposal('presentation')}
            disabled={generating}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
              mode === 'presentation'
                ? 'border-blue-500/40 bg-blue-500/15 text-blue-300'
                : 'border-zinc-800 bg-[#111114] text-zinc-300 hover:bg-zinc-900'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Apresentação (Sem Valor)
          </button>

          <button
            type="button"
            onClick={() => handleGenerateProposal('commercial')}
            disabled={generating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {generating ? 'Gerando PDF...' : 'Gerar Proposta Comercial (PDF)'}
          </button>
        </div>
      </div>

      {/* Top Executive Visual Meter Bar */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3.5">
            <span className="text-[11px] font-medium text-zinc-400">
              Setup Único (Implantação)
            </span>
            <p className="mt-1 font-mono text-2xl font-semibold text-zinc-50 tabular-nums">
              {formatBRL(totals.totalSetup)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {setupDiscountPct > 0
                ? `${setupDiscountPct}% desc. aplicado (${formatBRL(totals.grossSetup)})`
                : `${services.length} pilar(es) ativo(s)`}
            </p>
          </div>

          <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3.5">
            <span className="text-[11px] font-medium text-blue-300">
              Mensalidade Agência (MRR)
            </span>
            <p className="mt-1 font-mono text-2xl font-semibold text-blue-400 tabular-nums">
              {formatBRL(totals.totalMonthlyAgency)}/mês
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              Lucro est.:{' '}
              <span className="font-mono text-emerald-400">
                {formatBRL(totals.netMonthlyProfit)}
              </span>{' '}
              ({totals.marginPct}%)
            </p>
          </div>

          <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5">
            <span className="text-[11px] font-medium text-amber-300">
              {hostingProvider} + Verba Anúncios
            </span>
            <p className="mt-1 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
              {formatBRL(totals.totalDirectMonthly)}/mês
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              + {formatBRL(domainYearlyCost)}/ano domínio na {hostingProvider}
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3.5">
            <span className="text-[11px] font-medium text-emerald-300">
              1º Mês Total Cliente · ROI
            </span>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
              {formatBRL(totals.firstMonthTotalClient)}
            </p>
            <p className="mt-0.5 text-[11px] text-zinc-400">
              {totals.roiMultiple > 0
                ? `${totals.roiMultiple.toFixed(1)}x ROI · payback ~${totals.paybackDays}d`
                : 'Meses seguintes: ' + formatBRL(totals.ongoingMonthlyClient) + '/mês'}
            </p>
          </div>
        </div>

        {/* Visual Distribution Bar */}
        {totalInvestmentBreakdown > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-zinc-400">
              <span>Proporção Visual do Mês 1</span>
              <span className="font-mono text-zinc-300">
                Setup ({Math.round((totals.totalSetup / totalInvestmentBreakdown) * 100)}%) · MRR ({Math.round((totals.totalMonthlyAgency / totalInvestmentBreakdown) * 100)}%) · Verba/Infra ({Math.round((totals.totalDirectMonthly / totalInvestmentBreakdown) * 100)}%)
              </span>
            </div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-900">
              <div
                className="bg-zinc-200 transition-all"
                style={{ width: `${(totals.totalSetup / totalInvestmentBreakdown) * 100}%` }}
              />
              <div
                className="bg-blue-500 transition-all"
                style={{ width: `${(totals.totalMonthlyAgency / totalInvestmentBreakdown) * 100}%` }}
              />
              <div
                className="bg-emerald-500 transition-all"
                style={{ width: `${(totals.totalDirectMonthly / totalInvestmentBreakdown) * 100}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Main 2-Column Visual Studio */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Visual Calculator */}
        <div className="space-y-5 xl:col-span-6">
          {/* 1. Dados do Cliente + Presets + Pilares */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Layers className="h-3.5 w-3.5 text-blue-400" />
                1. Cliente, Pacotes &amp; Serviços
              </div>
              {prospects.length > 0 && (
                <select
                  onChange={(e) => handleSelectProspect(e.target.value)}
                  defaultValue=""
                  className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300"
                >
                  <option value="" disabled>
                    Importar lead do Kanban...
                  </option>
                  {prospects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.company_name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nome da Empresa / Cliente"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="Nicho (ex: Clínica Odonto)"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Cidade / Região"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
            </div>

            {/* Preset Pills */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {PRESET_PACKAGES.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                    activePreset === preset.id
                      ? 'border-blue-500/60 bg-blue-500/10'
                      : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
                  }`}
                >
                  <p className="text-[11px] font-semibold text-zinc-100 truncate">
                    {preset.name}
                  </p>
                  <p className="text-[10px] text-zinc-400 truncate">{preset.tag}</p>
                </button>
              ))}
            </div>

            {/* Pilares Toggles */}
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {SERVICE_OPTIONS.map((srv) => {
                const selected = activeSet.has(srv.id)
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => toggleService(srv.id)}
                    className={`rounded-lg border p-2.5 text-left transition-colors ${
                      selected
                        ? 'border-blue-500/50 bg-blue-500/10 text-zinc-100'
                        : 'border-zinc-800 bg-zinc-900/40 text-zinc-500 hover:text-zinc-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold truncate">
                        <PillarIcon id={srv.id} />
                        {srv.label.split(' ')[0]}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          selected ? 'bg-blue-400' : 'bg-zinc-700'
                        }`}
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 2. Cartões Visuais de Precificação por Pilar (Iniciando em R$ 0) */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Calculator className="h-3.5 w-3.5 text-blue-400" />
                2. Calculadora Visual por Serviço (Inicia em R$ 0)
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                  Desconto Setup (%):
                  <input
                    type="number"
                    min={0}
                    max={80}
                    value={setupDiscountPct}
                    onChange={(e) => setSetupDiscountPct(Number(e.target.value))}
                    className="w-14 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-right font-mono text-xs text-zinc-100"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-3">
              {SERVICE_OPTIONS.filter((s) => activeSet.has(s.id)).map((srv) => {
                const { setup, setSetup, monthly, setMonthly } = getPillarValues(srv.id)
                return (
                  <div
                    key={srv.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 space-y-3"
                    style={{ borderLeft: `3px solid ${srv.accent}` }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <PillarIcon id={srv.id} />
                        <div>
                          <p className="text-xs font-semibold text-zinc-100">{srv.label}</p>
                          <p className="text-[10px] text-zinc-500">{srv.tagline}</p>
                        </div>
                      </div>
                      <span className="rounded bg-zinc-900 px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                        Setup {formatBRL(setup)} + {formatBRL(monthly)}/mês
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {/* Setup Block */}
                      <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-zinc-300">
                            {srv.setupLabel}
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-zinc-500">R$</span>
                            <input
                              type="number"
                              min={0}
                              step={50}
                              value={setup}
                              onChange={(e) => setSetup(Math.max(0, Number(e.target.value)))}
                              className="w-20 rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-right font-mono text-xs text-zinc-100"
                            />
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={srv.setupMax}
                          step={50}
                          value={Math.min(setup, srv.setupMax)}
                          onChange={(e) => setSetup(Number(e.target.value))}
                          className="w-full accent-blue-500"
                        />
                        <div className="flex flex-wrap gap-1">
                          {srv.setupQuickValues.map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => setSetup(v)}
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                                setup === v
                                  ? 'bg-blue-600 text-white'
                                  : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800'
                              }`}
                            >
                              {v === 0 ? 'R$ 0' : formatBRL(v)}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Monthly Block */}
                      <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-zinc-300">
                            {srv.monthlyLabel}
                          </span>
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-zinc-500">R$</span>
                            <input
                              type="number"
                              min={0}
                              step={50}
                              value={monthly}
                              onChange={(e) => setMonthly(Math.max(0, Number(e.target.value)))}
                              className="w-20 rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-right font-mono text-xs text-blue-300"
                            />
                          </div>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={srv.monthlyMax}
                          step={50}
                          value={Math.min(monthly, srv.monthlyMax)}
                          onChange={(e) => setMonthly(Number(e.target.value))}
                          className="w-full accent-emerald-500"
                        />
                        <div className="flex flex-wrap gap-1">
                          {srv.monthlyQuickValues.map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => setMonthly(v)}
                              className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors ${
                                monthly === v
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-zinc-900 text-zinc-400 hover:bg-zinc-800'
                              }`}
                            >
                              {v === 0 ? 'R$ 0' : formatBRL(v)}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Hostinger + Ad Spend + Pie Breakdown */}
            <div className="grid grid-cols-1 items-center gap-4 rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4 sm:grid-cols-12">
              <div className="space-y-3 sm:col-span-7">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase text-zinc-300">
                    <Server className="h-3.5 w-3.5 text-amber-400" />
                    Domínio {hostingProvider} &amp; Verba Direta
                  </span>
                  <input
                    type="text"
                    value={hostingProvider}
                    onChange={(e) => setHostingProvider(e.target.value)}
                    className="w-28 rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-center text-[11px] font-medium text-amber-300"
                    title="Provedor de Domínio/Hospedagem"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-zinc-400">
                      Verba Ads/mês
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={adSpendBudget}
                      onChange={(e) => setAdSpendBudget(Math.max(0, Number(e.target.value)))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400">
                      Domínio ({hostingProvider})/ano
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={domainYearlyCost}
                      onChange={(e) => setDomainYearlyCost(Math.max(0, Number(e.target.value)))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400">
                      Hosp. ({hostingProvider})/mês
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={hostingMonthlyCost}
                      onChange={(e) => setHostingMonthlyCost(Math.max(0, Number(e.target.value)))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-zinc-800/70 pt-2">
                  <div>
                    <label className="block text-[10px] text-zinc-500">
                      Imposto (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={taxRatePct}
                      onChange={(e) => setTaxRatePct(Math.max(0, Number(e.target.value)))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">
                      Ferramentas (R$)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={internalToolCost}
                      onChange={(e) => setInternalToolCost(Math.max(0, Number(e.target.value)))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">
                      Horas/mês · {formatBRL(totals.hourlyRate)}/h
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={internalHoursPerMonth}
                      onChange={(e) =>
                        setInternalHoursPerMonth(Math.max(0, Number(e.target.value)))
                      }
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-300"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center sm:col-span-5">
                {totals.pieData.length === 0 ? (
                  <div className="flex h-32 w-full items-center justify-center rounded-lg border border-dashed border-zinc-800 text-[11px] text-zinc-500">
                    Valores mensais em R$ 0
                  </div>
                ) : (
                  <div className="h-32 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={totals.pieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={30}
                          outerRadius={50}
                          paddingAngle={3}
                        >
                          {totals.pieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(v) => formatBRL(Number(v))}
                          contentStyle={{
                            backgroundColor: '#18181b',
                            borderColor: '#27272a',
                            borderRadius: '8px',
                            fontSize: '11px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 text-[10px] text-zinc-400">
                  {totals.pieData.map((d) => (
                    <span key={d.name} className="inline-flex items-center gap-1">
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: d.color }}
                      />
                      {d.name.split(' ')[0]}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Portfólio de Sites de Clientes Ativos p/ Incluir na Proposta */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Globe className="h-3.5 w-3.5 text-sky-400" />
                3. Portfólio na Proposta ({selectedPortfolioSites.length} site(s) selecionado(s))
              </div>
              <span className="text-[11px] text-zinc-500">Clientes Ativos com Site</span>
            </div>

            {activePortfolioClients.length === 0 ? (
              <p className="rounded-lg border border-dashed border-zinc-800 p-3 text-[11px] text-zinc-500">
                Nenhum cliente ativo possui URL de site preenchida ainda. Cadastre o site em Dashboard &amp; Clientes para exibi-lo automaticamente nas suas propostas!
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {activePortfolioClients.map((client) => {
                  const checked = !excludedPortfolioIds.includes(client.id)
                  return (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => togglePortfolioClient(client.id)}
                      className={`flex items-center justify-between gap-2 rounded-lg border p-2.5 text-left transition-colors ${
                        checked
                          ? 'border-sky-500/40 bg-sky-500/10'
                          : 'border-zinc-800 bg-zinc-950/60 opacity-60 hover:opacity-100'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-zinc-100">
                          {client.name}
                        </p>
                        <p className="truncate font-mono text-[10px] text-sky-300">
                          {client.website_url}
                        </p>
                      </div>
                      <span
                        className={`h-4 w-4 shrink-0 rounded border flex items-center justify-center ${
                          checked
                            ? 'border-sky-400 bg-sky-500 text-zinc-950'
                            : 'border-zinc-700'
                        }`}
                      >
                        {checked && <Check className="h-3 w-3" />}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* 4. Visual ROI Funnel Simulator */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                4. Simulador de Retorno (Para Reunião)
              </div>
              <span className="font-mono text-xs text-zinc-400">
                Custo/Lead est.:{' '}
                <strong className="text-zinc-100">
                  {formatBRLDetailed(
                    totals.leads > 0 ? adSpendBudget / totals.leads : 0,
                  )}
                </strong>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  CPC Est. (R$)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={estimatedCpc}
                  onChange={(e) => setEstimatedCpc(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Conv. LP (%)
                </label>
                <input
                  type="number"
                  min={0}
                  value={lpConversionRate}
                  onChange={(e) => setLpConversionRate(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Fechamento (%)
                </label>
                <input
                  type="number"
                  min={0}
                  value={closeRate}
                  onChange={(e) => setCloseRate(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Ticket Médio (R$)
                </label>
                <input
                  type="number"
                  min={0}
                  value={avgTicket}
                  onChange={(e) => setAvgTicket(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-1">
              {[
                { label: 'Cliques', val: String(totals.clicks), pct: '100%', bar: 'bg-zinc-600' },
                { label: 'Leads WhatsApp', val: `~${totals.leads}`, pct: `${lpConversionRate}%`, bar: 'bg-blue-500' },
                { label: 'Vendas Est.', val: `~${totals.sales}`, pct: `${closeRate}%`, bar: 'bg-sky-400' },
                { label: 'Faturamento', val: formatBRL(totals.revenue), pct: `${totals.roiMultiple.toFixed(1)}x`, bar: 'bg-emerald-500' },
              ].map((step) => (
                <div
                  key={step.label}
                  className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-2.5"
                >
                  <div className="flex items-center justify-between text-[10px] text-zinc-400">
                    <span>{step.label}</span>
                    <span className="font-mono text-zinc-300">{step.pct}</span>
                  </div>
                  <p className="mt-1 font-mono text-sm font-semibold text-zinc-100">
                    {step.val}
                  </p>
                  <div className={`mt-1.5 h-1 w-full rounded-full ${step.bar}`} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Rich Explanatory Executive Proposal Document */}
        <div className="space-y-4 xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#111114] px-4 py-3">
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
              <button
                type="button"
                onClick={() => setMode('presentation')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  mode === 'presentation'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Apresentação (Sem Valor)
              </button>
              <button
                type="button"
                onClick={() => setMode('commercial')}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  mode === 'commercial'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Comercial (Com Valores)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyWhatsapp}
                className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
              >
                {copiedWa ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    WhatsApp
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
              >
                {generated?.pdf_base64 ? (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    Baixar PDF Oficial
                  </>
                ) : (
                  <>
                    <Printer className="h-3.5 w-3.5" />
                    Imprimir / PDF
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Executive Explanatory Document Sheet */}
          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl">
            <div
              className="border-b border-zinc-800 px-6 py-6"
              style={{
                background:
                  'radial-gradient(circle at 90% 15%, rgba(59,130,246,0.18), transparent 55%), #131318',
                borderTop: `3px solid ${mode === 'presentation' ? '#3b82f6' : '#10b981'}`,
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded border border-zinc-700/80 bg-zinc-900/90 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                    <Sparkles className="h-3 w-3" />
                    {mode === 'presentation'
                      ? 'Apresentação Técnica Explicativa (Sem Valores)'
                      : 'Proposta Comercial Oficial & Escopo Ponto a Ponto'}
                  </span>
                  <h2 className="mt-2 text-lg font-semibold text-zinc-50">
                    {clientName || 'Sua Empresa'} — {niche || 'Presença Digital & Vendas'}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {city || 'Brasil'} · Domínio/Hosp. {hostingProvider} · Vigência: {contractMonths} meses · Validade: {validityDays} dias
                  </p>
                </div>

                <div className="flex gap-2">
                  <label className="text-[10px] text-zinc-500">
                    Validade (dias)
                    <input
                      type="number"
                      min={1}
                      value={validityDays}
                      onChange={(e) => setValidityDays(Number(e.target.value))}
                      className="mt-1 block w-16 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-200"
                    />
                  </label>
                  <label className="text-[10px] text-zinc-500">
                    Contrato (meses)
                    <input
                      type="number"
                      min={1}
                      value={contractMonths}
                      onChange={(e) => setContractMonths(Number(e.target.value))}
                      className="mt-1 block w-16 rounded border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-xs text-zinc-200"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="space-y-6 p-6 text-xs">
              {/* Visão Geral */}
              <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-400">
                  1. Objetivo do Projeto &amp; Como Vamos Gerar Clientes
                </p>
                <p className="leading-relaxed text-zinc-300">
                  Este projeto foi estruturado sob medida para a <strong className="text-zinc-100">{clientName || 'sua empresa'}</strong> em{' '}
                  <strong className="text-zinc-100">{city || 'sua região'}</strong> unir posicionamento profissional, carregamento instantâneo no celular
                  e rastreamento completo de cada pessoa que clicar para falar com você no WhatsApp.
                </p>
              </div>

              {/* Tópicos Detalhados de Tudo o que Entrega */}
              <div className="space-y-4">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  2. Explicação Detalhada do Que Está Incluso na Entrega
                </h3>

                {SERVICE_OPTIONS.filter((s) => activeSet.has(s.id)).map((srv, idx) => (
                  <div
                    key={srv.id}
                    className="rounded-xl border border-zinc-800/90 bg-zinc-900/35 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-800/70 pb-2.5">
                      <div className="flex items-center gap-2 font-semibold text-zinc-100">
                        <PillarIcon id={srv.id} />
                        <span>
                          2.{idx + 1}. {srv.label}
                        </span>
                      </div>
                      <span className="text-[10px] text-zinc-400">{srv.tagline}</span>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {srv.topics.map((topic) => (
                        <div
                          key={topic.title}
                          className="rounded-lg border border-zinc-800/80 bg-zinc-950/60 p-3 space-y-1"
                        >
                          <p className="flex items-start gap-1.5 font-semibold text-zinc-200 text-[11px]">
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                            <span>{topic.title}</span>
                          </p>
                          <p className="pl-5 text-[11px] leading-relaxed text-zinc-400">
                            {topic.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Portfólio de Sites Reais (Clientes Ativos) */}
              {selectedPortfolioSites.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                      <Globe className="h-3.5 w-3.5 text-sky-400" />
                      3. Exemplos Reais de Sites Desenvolvidos (Clientes Ativos)
                    </span>
                    <span className="text-[10px] text-zinc-500">Clique para abrir ao vivo</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {selectedPortfolioSites.map((site) => (
                      <a
                        key={`${site.name}-${site.website_url}`}
                        href={site.website_url}
                        target="_blank"
                        rel="noreferrer"
                        className="group flex items-center justify-between gap-2 rounded-xl border border-sky-500/25 bg-sky-500/5 p-3 transition-colors hover:border-sky-400/50 hover:bg-sky-500/10"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-zinc-100">{site.name}</p>
                          <p className="text-[10px] text-zinc-400">{site.niche}</p>
                          <p className="mt-0.5 truncate font-mono text-[10px] text-sky-300 group-hover:underline">
                            {site.website_url}
                          </p>
                        </div>
                        <ExternalLink className="h-4 w-4 shrink-0 text-sky-400" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Cronograma de Implantação */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Calendar className="h-3.5 w-3.5 text-blue-400" />
                  4. Etapas &amp; Cronograma de Entrega (3 Semanas)
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {[
                    [
                      'Semana 1 · Fundação',
                      `Registro/configuração de domínio e hospedagem na ${hostingProvider}, envio de logo/fotos e briefing estratégico.`,
                    ],
                    [
                      'Semana 2 · Criação & Tags',
                      'Construção da Landing Page, botão inteligente de WhatsApp, SSL/HTTPS, Google Analytics 4 e Meta Pixel.',
                    ],
                    [
                      'Semana 3 · No Ar!',
                      'Publicação no domínio oficial, ativação das campanhas Google Ads / Google Meu Negócio e início dos contatos.',
                    ],
                  ].map(([wk, desc]) => (
                    <div
                      key={wk}
                      className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3"
                    >
                      <span className="font-mono text-[11px] font-semibold text-blue-400">
                        {wk}
                      </span>
                      <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">{desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5. Transparência Hostinger */}
              <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-400" />
                  5. Transparência Total: Domínio na {hostingProvider} &amp; Propriedade das Contas
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-300">
                  • <strong className="text-zinc-100">Domínio &amp; Hospedagem ({hostingProvider}):</strong> O domínio (.com.br/.com) e a hospedagem na{' '}
                  <strong className="text-amber-300">{hostingProvider}</strong> são adquiridos diretamente em seu CPF/CNPJ. O site e a estrutura pertencem 100% à sua empresa.<br />
                  • <strong className="text-zinc-100">Contas de Anúncios &amp; Dados:</strong> Google Ads, Google Analytics 4 e Google Meu Negócio ficam em titularidade total do cliente.<br />
                  • <strong className="text-zinc-100">Compromisso Conjunto:</strong> Nossa parte garante agilidade técnica e otimização; a empresa se compromete a aprovar o visual em até 48h e atender rápido no WhatsApp.
                </p>
              </div>

              {/* Commercial Pricing Table (Hidden in Presentation mode) */}
              {mode === 'commercial' ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-emerald-300">
                      6. Investimento Detalhado
                    </h3>
                    <span className="font-mono text-[11px] text-emerald-400">
                      Mês 1 Total: {formatBRL(totals.firstMonthTotalClient)}
                    </span>
                  </div>

                  <div className="divide-y divide-emerald-500/15 font-mono text-xs">
                    <div className="flex justify-between py-1.5">
                      <span className="text-zinc-300">
                        1. Setup Único (Implantação do Projeto + {hostingProvider})
                      </span>
                      <span className="font-semibold text-zinc-100">
                        {formatBRL(totals.totalSetup)}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5">
                      <span className="text-zinc-300">
                        2. Mensalidade Agência (Gestão + Manutenção)
                      </span>
                      <span className="font-semibold text-zinc-100">
                        {formatBRL(totals.totalMonthlyAgency)}/mês
                      </span>
                    </div>
                    {activeSet.has('google_ads') && (
                      <div className="flex justify-between py-1.5">
                        <span className="text-zinc-400">
                          3. Verba de Anúncios (paga direto ao Google Ads)
                        </span>
                        <span className="text-zinc-200">
                          {formatBRL(adSpendBudget)}/mês
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between py-1.5">
                      <span className="text-zinc-400">
                        4. Registro de Domínio na {hostingProvider} (em nome do cliente)
                      </span>
                      <span className="text-zinc-200">
                        {formatBRL(domainYearlyCost)}/ano
                      </span>
                    </div>
                    {hostingMonthlyCost > 0 && (
                      <div className="flex justify-between py-1.5">
                        <span className="text-zinc-400">
                          5. Plano de Hospedagem na {hostingProvider}
                        </span>
                        <span className="text-zinc-200">
                          {formatBRL(hostingMonthlyCost)}/mês
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="pt-1">
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Condições de Pagamento (inclusas no PDF):
                    </label>
                    <input
                      type="text"
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value)}
                      className="w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-4 text-center">
                  <p className="text-xs font-medium text-blue-300">
                    Modo Apresentação ativo — valores ocultados para você apresentar todo o projeto, tópicos e sites do portfólio antes de revelar o investimento.
                  </p>
                  <button
                    type="button"
                    onClick={() => setMode('commercial')}
                    className="mt-2 rounded-md border border-blue-500/30 bg-blue-500/15 px-3 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-500/25"
                  >
                    Revelar Valores na Proposta &rarr;
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
