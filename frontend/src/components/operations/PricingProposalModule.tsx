import {
  Calculator,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  Layers,
  Printer,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { formatBRL, formatBRLDetailed } from '../../lib/formatters'
import { operationsService } from '../../services/operationsService'
import type {
  ProposalMode,
  ProposalResponseData,
  Prospect,
  ServicePillar,
} from '../../types/agency'

interface PricingProposalModuleProps {
  prospects: Prospect[]
}

const SERVICE_OPTIONS: Array<{
  id: ServicePillar
  label: string
  desc: string
  deliverables: string[]
}> = [
  {
    id: 'landing_page',
    label: 'Landing Page',
    desc: 'Design, copy, WhatsApp rastreável, GA4, Pixel e SSL',
    deliverables: [
      'Layout exclusivo na identidade visual da marca (Mobile-first)',
      'Botão flutuante de WhatsApp com mensagem pré-preenchida e UTM',
      'Instalação completa: SSL/HTTPS, Google Tag Manager, GA4 e Meta Pixel',
      'Configuração de domínio próprio (.com.br) e hospedagem otimizada',
    ],
  },
  {
    id: 'google_ads',
    label: 'Google Ads',
    desc: 'Campanha Rede de Pesquisa 10/10 e otimização semanal',
    deliverables: [
      'Estruturação de grupos de anúncios alinhados 10/10 com a página',
      'Pesquisa de palavras-chave fundo de funil + lista de negativação',
      'Configuração de metas de conversão reais (cliques no WhatsApp/formulário)',
      'Otimização semanal de lances e relatório executivo mensal didático',
    ],
  },
  {
    id: 'gbp',
    label: 'Google Meu Negócio',
    desc: 'Otimização SEO local, categorias, fotos e QR 5★',
    deliverables: [
      'Auditoria e ajuste de categoria principal + categorias secundárias',
      'Descrição SEO Local (750 chars), serviços/produtos e link com UTM',
      'Padronização de fotos estratégicas e rotina de postagens locais',
      'Cartão com Link Direto e QR Code de Avaliação 5 Estrelas para balcão',
    ],
  },
  {
    id: 'automation',
    label: 'Automação',
    desc: 'Integração de leads em CRM e resposta rápida WhatsApp',
    deliverables: [
      'Webhook automático enviando leads do site para CRM/planilha',
      'Fluxo de pré-atendimento e alerta imediato no WhatsApp comercial',
    ],
  },
]

const PRESET_PACKAGES = [
  {
    id: 'presenca',
    name: 'Presença Local',
    tag: 'LP + GBP',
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
    tag: 'LP + Google Ads',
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
    tag: 'Completo',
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

export function PricingProposalModule({ prospects }: PricingProposalModuleProps) {
  const [clientName, setClientName] = useState(
    prospects[0]?.company_name || 'Clínica OrtoMais',
  )
  const [niche, setNiche] = useState(
    prospects[0]?.niche || 'Ortopedia e Fisioterapia',
  )
  const [city, setCity] = useState(prospects[0]?.city || 'Campinas, SP')
  const [activePreset, setActivePreset] = useState<string>('tracao')
  const [services, setServices] = useState<ServicePillar[]>([
    'landing_page',
    'google_ads',
    'gbp',
  ])
  const [mode, setMode] = useState<ProposalMode>('commercial')

  // Setup único
  const [setupLp, setSetupLp] = useState(1800)
  const [setupAds, setSetupAds] = useState(700)
  const [setupGbp, setSetupGbp] = useState(600)
  const [setupAutomation, setSetupAutomation] = useState(900)
  const [setupDiscountPct, setSetupDiscountPct] = useState(0)

  // Mensalidade recorrente agência
  const [monthlyAdsFee, setMonthlyAdsFee] = useState(1500)
  const [monthlyLpHostingFee, setMonthlyLpHostingFee] = useState(180)
  const [monthlyGbpFee, setMonthlyGbpFee] = useState(400)
  const [monthlyAutomationFee, setMonthlyAutomationFee] = useState(300)

  // Custos diretos pagos pelo cliente
  const [adSpendBudget, setAdSpendBudget] = useState(1500)
  const [domainYearlyCost, setDomainYearlyCost] = useState(40)
  const [hostingMonthlyCost, setHostingMonthlyCost] = useState(49)

  // Margem interna solo-founder
  const [taxRatePct, setTaxRatePct] = useState(6)
  const [internalToolCost, setInternalToolCost] = useState(120)
  const [internalHoursPerMonth, setInternalHoursPerMonth] = useState(8)

  // Simulador de ROI para reunião
  const [estimatedCpc, setEstimatedCpc] = useState(2.2)
  const [lpConversionRate, setLpConversionRate] = useState(8)
  const [closeRate, setCloseRate] = useState(20)
  const [avgTicket, setAvgTicket] = useState(850)

  // Condições
  const [validityDays, setValidityDays] = useState(7)
  const [contractMonths, setContractMonths] = useState(3)
  const [paymentTerms, setPaymentTerms] = useState(
    'Setup 50% na aprovação + 50% na entrega. Mensalidade via Pix ou Boleto todo dia 10.',
  )

  const [generated, setGenerated] = useState<ProposalResponseData | null>(null)
  const [generating, setGenerating] = useState(false)
  const [copiedWa, setCopiedWa] = useState(false)

  const activeSet = useMemo(() => new Set(services), [services])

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

    // Lucro líquido interno mensal (após impostos e ferramentas)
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

    // Simulador ROI
    const clicks =
      activeSet.has('google_ads') && estimatedCpc > 0
        ? Math.round(adSpendBudget / estimatedCpc)
        : 220
    const leads = Math.max(1, Math.round((clicks * lpConversionRate) / 100))
    const sales = Math.max(1, Math.round((leads * closeRate) / 100))
    const revenue = sales * avgTicket
    const roiMultiple =
      ongoingMonthlyClient > 0 ? revenue / ongoingMonthlyClient : 0
    const paybackDays =
      revenue > 0 ? Math.max(3, Math.round((firstMonthTotalClient / revenue) * 30)) : 30

    const pieData = [
      { name: 'Fee Agência (MRR)', value: totalMonthlyAgency, color: '#3b82f6' },
      {
        name: 'Verba Google Ads',
        value: activeSet.has('google_ads') ? adSpendBudget : 0,
        color: '#10b981',
      },
      { name: 'Infra / Hospedagem', value: hostingMonthlyCost, color: '#f59e0b' },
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
    setSetupLp(preset.setupLp || 1800)
    setSetupAds(preset.setupAds || 700)
    setSetupGbp(preset.setupGbp || 600)
    setSetupAutomation(preset.setupAutomation || 900)
    setMonthlyAdsFee(preset.monthlyAdsFee || 1500)
    setMonthlyLpHostingFee(preset.monthlyLpHostingFee || 180)
    setMonthlyGbpFee(preset.monthlyGbpFee || 400)
    setMonthlyAutomationFee(preset.monthlyAutomationFee || 300)
    setAdSpendBudget(preset.adSpendBudget || 1500)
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
        client_name: clientName,
        niche,
        city,
        mode: targetMode,
        services,
        primary_color: '#3b82f6',
        setup_lp: setupLp,
        setup_ads: setupAds,
        setup_gbp: setupGbp,
        setup_automation: setupAutomation,
        monthly_ads_fee: monthlyAdsFee,
        monthly_lp_hosting_fee: monthlyLpHostingFee,
        monthly_gbp_fee: monthlyGbpFee,
        monthly_automation_fee: monthlyAutomationFee,
        ad_spend_budget: adSpendBudget,
        domain_yearly_cost: domainYearlyCost,
        hosting_monthly_cost: hostingMonthlyCost,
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
      const slug = clientName.toLowerCase().replace(/[^a-z0-9]+/g, '-')
      a.href = url
      a.download = `${mode === 'presentation' ? 'apresentacao' : 'proposta'}-${slug}.pdf`
      a.click()
      URL.revokeObjectURL(url)
      return
    }
    window.print()
  }

  const handleCopyWhatsapp = async () => {
    const text =
      generated?.whatsapp_summary ||
      `Olá! Preparei a proposta para a *${clientName}*:\n• Setup Único: ${formatBRL(totals.totalSetup)}\n• Mensalidade Agência: ${formatBRL(totals.totalMonthlyAgency)}/mês\n• Verba Google Ads: ${formatBRL(adSpendBudget)}/mês`
    await navigator.clipboard.writeText(text)
    setCopiedWa(true)
    setTimeout(() => setCopiedWa(false), 1800)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Estúdio de Precificação, ROI & Propostas
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Monte pacotes visuais, calcule sua margem real e apresente a proposta <strong>Sem Valores</strong> ou <strong>Com Valores Discriminados</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            {generating ? 'Gerando PDF...' : 'Gerar Proposta Comercial (Com Valores)'}
          </button>
        </div>
      </div>

      {/* Top Executive Summary Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] font-medium text-zinc-400">
            Setup Único (Implantação)
          </span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-zinc-50 tabular-nums">
            {formatBRL(totals.totalSetup)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            {setupDiscountPct > 0
              ? `Com ${setupDiscountPct}% de desconto aplicado`
              : `${services.length} pilar(es) selecionado(s)`}
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] font-medium text-zinc-400">
            Mensalidade Agência (MRR)
          </span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-blue-400 tabular-nums">
            {formatBRL(totals.totalMonthlyAgency)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Líquido estimado:{' '}
            <span className="font-mono text-emerald-400">
              {formatBRL(totals.netMonthlyProfit)}
            </span>{' '}
            ({totals.marginPct}%)
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] font-medium text-zinc-400">
            Verba Direta & Infra (Cliente)
          </span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
            {formatBRL(totals.totalDirectMonthly)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            + {formatBRL(domainYearlyCost)}/ano registro de domínio
          </p>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] font-medium text-zinc-400">
            Retorno Projetado / Payback
          </span>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
            {totals.roiMultiple.toFixed(1)}x ROI
          </p>
          <p className="mt-1 text-[11px] text-zinc-500">
            Payback estimado em ~{totals.paybackDays} dias
          </p>
        </div>
      </div>

      {/* Main 2-Column Interactive Studio */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Visual Controls, Sliders, Composition Donut, ROI Funnel */}
        <div className="space-y-5 xl:col-span-6">
          {/* 1. Presets & Client Selection */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Layers className="h-3.5 w-3.5 text-blue-400" />
                1. Pacotes Prontos & Pilares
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

            {/* Preset Pills */}
            <div className="grid grid-cols-3 gap-2">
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
                  <p className="text-xs font-semibold text-zinc-100">
                    {preset.name}
                  </p>
                  <p className="text-[10px] text-zinc-400">{preset.tag}</p>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Empresa"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={niche}
                onChange={(e) => setNiche(e.target.value)}
                placeholder="Nicho"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Cidade"
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              />
            </div>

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
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{srv.label}</span>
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

          {/* 2. Interactive Pricing Sliders & Margin Chart */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <Calculator className="h-3.5 w-3.5 text-blue-400" />
                2. Ajuste Visual de Valores & Custos
              </div>
              <span className="font-mono text-xs text-emerald-400">
                {formatBRL(totals.hourlyRate)}/hora líquido
              </span>
            </div>

            {/* Setup & Mensalidade Visual Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {/* Setup Único */}
              <div className="space-y-3 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase text-zinc-300">
                    Setup Único
                  </span>
                  <span className="font-mono text-xs font-semibold text-zinc-100">
                    {formatBRL(totals.totalSetup)}
                  </span>
                </div>

                {activeSet.has('landing_page') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Landing Page</span>
                      <span className="font-mono text-zinc-200">{formatBRL(setupLp)}</span>
                    </div>
                    <input
                      type="range"
                      min={800}
                      max={5000}
                      step={100}
                      value={setupLp}
                      onChange={(e) => setSetupLp(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                )}

                {activeSet.has('google_ads') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Setup Google Ads</span>
                      <span className="font-mono text-zinc-200">{formatBRL(setupAds)}</span>
                    </div>
                    <input
                      type="range"
                      min={300}
                      max={2500}
                      step={50}
                      value={setupAds}
                      onChange={(e) => setSetupAds(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                )}

                {activeSet.has('gbp') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Otimização GBP</span>
                      <span className="font-mono text-zinc-200">{formatBRL(setupGbp)}</span>
                    </div>
                    <input
                      type="range"
                      min={300}
                      max={2000}
                      step={50}
                      value={setupGbp}
                      onChange={(e) => setSetupGbp(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                )}

                {activeSet.has('automation') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Setup Automação</span>
                      <span className="font-mono text-zinc-200">{formatBRL(setupAutomation)}</span>
                    </div>
                    <input
                      type="range"
                      min={400}
                      max={3500}
                      step={100}
                      value={setupAutomation}
                      onChange={(e) => setSetupAutomation(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                )}

                <label className="flex items-center justify-between border-t border-zinc-800 pt-2 text-[11px] text-zinc-400">
                  <span>Desconto Setup (%)</span>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={setupDiscountPct}
                    onChange={(e) => setSetupDiscountPct(Number(e.target.value))}
                    className="w-16 rounded border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-right font-mono text-zinc-100"
                  />
                </label>
              </div>

              {/* Mensalidades */}
              <div className="space-y-3 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase text-zinc-300">
                    Recorrente (MRR)
                  </span>
                  <span className="font-mono text-xs font-semibold text-blue-400">
                    {formatBRL(totals.totalMonthlyAgency)}/mês
                  </span>
                </div>

                {activeSet.has('google_ads') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Gestão Google Ads</span>
                      <span className="font-mono text-zinc-200">{formatBRL(monthlyAdsFee)}</span>
                    </div>
                    <input
                      type="range"
                      min={600}
                      max={5000}
                      step={100}
                      value={monthlyAdsFee}
                      onChange={(e) => setMonthlyAdsFee(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                )}

                {activeSet.has('landing_page') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Manutenção / SSL Site</span>
                      <span className="font-mono text-zinc-200">{formatBRL(monthlyLpHostingFee)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={600}
                      step={20}
                      value={monthlyLpHostingFee}
                      onChange={(e) => setMonthlyLpHostingFee(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                )}

                {activeSet.has('gbp') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Gestão Mensal GBP</span>
                      <span className="font-mono text-zinc-200">{formatBRL(monthlyGbpFee)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1500}
                      step={50}
                      value={monthlyGbpFee}
                      onChange={(e) => setMonthlyGbpFee(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                )}

                {activeSet.has('automation') && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] text-zinc-400">
                      <span>Suporte Automação</span>
                      <span className="font-mono text-zinc-200">{formatBRL(monthlyAutomationFee)}</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1500}
                      step={50}
                      value={monthlyAutomationFee}
                      onChange={(e) => setMonthlyAutomationFee(Number(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Client Pass-through + Donut Chart */}
            <div className="grid grid-cols-1 items-center gap-4 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4 sm:grid-cols-12">
              <div className="space-y-2.5 sm:col-span-7">
                <p className="text-[11px] font-semibold uppercase text-zinc-300">
                  Custos Diretos do Cliente & Margem Interna
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-zinc-400">
                      Verba Ads/mês
                    </label>
                    <input
                      type="number"
                      value={adSpendBudget}
                      onChange={(e) => setAdSpendBudget(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400">
                      Domínio/ano
                    </label>
                    <input
                      type="number"
                      value={domainYearlyCost}
                      onChange={(e) => setDomainYearlyCost(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400">
                      Hosp./mês
                    </label>
                    <input
                      type="number"
                      value={hostingMonthlyCost}
                      onChange={(e) => setHostingMonthlyCost(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-100"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div>
                    <label className="block text-[10px] text-zinc-500">
                      Imposto (%)
                    </label>
                    <input
                      type="number"
                      value={taxRatePct}
                      onChange={(e) => setTaxRatePct(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">
                      Ferramentas
                    </label>
                    <input
                      type="number"
                      value={internalToolCost}
                      onChange={(e) => setInternalToolCost(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-500">
                      Horas/mês
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={internalHoursPerMonth}
                      onChange={(e) =>
                        setInternalHoursPerMonth(Math.max(1, Number(e.target.value)))
                      }
                      className="mt-1 w-full rounded border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-xs text-zinc-300"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-col items-center sm:col-span-5">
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

          {/* 3. Visual ROI Funnel Simulator */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
                3. Simulador Visual de Funil (P/ Reunião de Vendas)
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
                  CPC (R$)
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={estimatedCpc}
                  onChange={(e) => setEstimatedCpc(Number(e.target.value))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Conv. LP (%)
                </label>
                <input
                  type="number"
                  value={lpConversionRate}
                  onChange={(e) => setLpConversionRate(Number(e.target.value))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Fechamento (%)
                </label>
                <input
                  type="number"
                  value={closeRate}
                  onChange={(e) => setCloseRate(Number(e.target.value))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Ticket Médio
                </label>
                <input
                  type="number"
                  value={avgTicket}
                  onChange={(e) => setAvgTicket(Number(e.target.value))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
            </div>

            {/* Visual Funnel Step Progression */}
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

        {/* Right: Rich Executive Proposal Document Deck */}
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
                    Baixar PDF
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

          {/* Executive Document Card */}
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
                      ? 'Apresentação Técnica & Escopo (Sem Valores)'
                      : 'Proposta Comercial Oficial (Valores Discriminados)'}
                  </span>
                  <h2 className="mt-2 text-lg font-semibold text-zinc-50">
                    {clientName || 'Cliente'} — {niche || 'Presença Digital'}
                  </h2>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {city || 'Brasil'} · Vigência sugerida: {contractMonths} meses · Validade: {validityDays} dias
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

            <div className="space-y-5 p-6 text-xs">
              {/* Deliverables Scope */}
              <div className="space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Escopo Técnico Detalhado
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {SERVICE_OPTIONS.filter((s) => activeSet.has(s.id)).map((srv) => (
                    <div
                      key={srv.id}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-3.5 space-y-2"
                    >
                      <div className="flex items-center gap-1.5 font-semibold text-zinc-100">
                        <CheckCircle2 className="h-3.5 w-3.5 text-blue-400" />
                        <span>{srv.label}</span>
                      </div>
                      <ul className="space-y-1 text-[11px] leading-snug text-zinc-400">
                        {srv.deliverables.map((deliv, i) => (
                          <li key={i}>• {deliv}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3-Week Timeline */}
              <div className="space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  <Calendar className="h-3.5 w-3.5 text-blue-400" />
                  Cronograma de Implantação (3 Semanas)
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {[
                    ['Semana 1', 'Acessos, Briefing, Domínio e Brand Kit'],
                    ['Semana 2', 'Landing Page, Botão WhatsApp, GA4 & Pixel'],
                    ['Semana 3', 'Go-Live Google Ads, GBP & Primeiros Leads'],
                  ].map(([wk, desc]) => (
                    <div
                      key={wk}
                      className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3"
                    >
                      <span className="font-mono text-[11px] font-semibold text-blue-400">
                        {wk}
                      </span>
                      <p className="mt-1 text-[11px] text-zinc-300">{desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Transparency Split: Responsibilities */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-zinc-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                  Responsabilidades & Transparência Operacional
                </div>
                <p className="text-[11px] leading-relaxed text-zinc-400">
                  • Todas as contas (Domínio Registro.br, Google Ads, GA4 e Perfil Google) ficam no CNPJ/CPF e posse total do cliente.<br />
                  • O cliente se compromete a aprovar o layout em até 48h e manter atendimento ágil dos leads no WhatsApp.
                </p>
              </div>

              {/* Commercial Pricing Table (Hidden in Presentation mode) */}
              {mode === 'commercial' ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-emerald-300">
                      Investimento Discriminado
                    </h3>
                    <span className="font-mono text-[11px] text-emerald-400">
                      Mês 1 Total: {formatBRL(totals.firstMonthTotalClient)}
                    </span>
                  </div>

                  <div className="divide-y divide-emerald-500/15 font-mono text-xs">
                    <div className="flex justify-between py-1.5">
                      <span className="text-zinc-300">
                        1. Setup Único (Implantação & Configurações)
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
                          3. Verba de Anúncios (paga direto ao Google)
                        </span>
                        <span className="text-zinc-200">
                          {formatBRL(adSpendBudget)}/mês
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between py-1.5">
                      <span className="text-zinc-400">
                        4. Domínio .com.br (pago ao Registro.br)
                      </span>
                      <span className="text-zinc-200">
                        {formatBRL(domainYearlyCost)}/ano
                      </span>
                    </div>
                    {hostingMonthlyCost > 0 && (
                      <div className="flex justify-between py-1.5">
                        <span className="text-zinc-400">
                          5. Hospedagem / Servidor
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
                    Modo Apresentação ativo — valores ocultados para você apresentar o projeto antes do fechamento.
                  </p>
                  <button
                    type="button"
                    onClick={() => setMode('commercial')}
                    className="mt-2 rounded-md border border-blue-500/30 bg-blue-500/15 px-3 py-1 text-[11px] font-medium text-blue-200 hover:bg-blue-500/25"
                  >
                    Revelar Valores na Proposta →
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
