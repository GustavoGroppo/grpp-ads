import {
  Calculator,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  Printer,
  TrendingUp,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { formatBRL } from '../../lib/formatters'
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

const SERVICE_OPTIONS: Array<{ id: ServicePillar; label: string; desc: string }> = [
  {
    id: 'landing_page',
    label: 'Criação de Landing Page',
    desc: 'Design, copy, WhatsApp rastreável, GA4, Pixel e infraestrutura',
  },
  {
    id: 'google_ads',
    label: 'Gestão de Google Ads',
    desc: 'Campanha Rede de Pesquisa 10/10, palavras negativas e otimização',
  },
  {
    id: 'gbp',
    label: 'Google Meu Negócio (GBP)',
    desc: 'Otimização SEO local, categorias, fotos, posts e QR de avaliações 5★',
  },
  {
    id: 'automation',
    label: 'Automação (Futuro / CRM)',
    desc: 'Integração de leads em planilha/CRM e resposta automática no WhatsApp',
  },
]

export function PricingProposalModule({ prospects }: PricingProposalModuleProps) {
  const [clientName, setClientName] = useState(
    prospects[0]?.company_name || 'Clínica OrtoMais',
  )
  const [niche, setNiche] = useState(prospects[0]?.niche || 'Ortopedia e Fisioterapia')
  const [city, setCity] = useState(prospects[0]?.city || 'Campinas, SP')
  const [services, setServices] = useState<ServicePillar[]>([
    'landing_page',
    'google_ads',
    'gbp',
  ])
  const [mode, setMode] = useState<ProposalMode>('presentation')

  // Setup único
  const [setupLp, setSetupLp] = useState(1800)
  const [setupAds, setSetupAds] = useState(700)
  const [setupGbp, setSetupGbp] = useState(600)
  const [setupAutomation, setSetupAutomation] = useState(900)

  // Mensalidade recorrente agência
  const [monthlyAdsFee, setMonthlyAdsFee] = useState(1500)
  const [monthlyLpHostingFee, setMonthlyLpHostingFee] = useState(180)
  const [monthlyGbpFee, setMonthlyGbpFee] = useState(400)
  const [monthlyAutomationFee, setMonthlyAutomationFee] = useState(300)

  // Custos diretos pagos pelo cliente (transparência total)
  const [adSpendBudget, setAdSpendBudget] = useState(1500)
  const [domainYearlyCost, setDomainYearlyCost] = useState(40)
  const [hostingMonthlyCost, setHostingMonthlyCost] = useState(49)

  // Simulador de ROI para reunião
  const [estimatedCpc, setEstimatedCpc] = useState(2.2)
  const [lpConversionRate, setLpConversionRate] = useState(8)
  const [closeRate, setCloseRate] = useState(20)
  const [avgTicket, setAvgTicket] = useState(850)

  // Condições
  const validityDays = 7
  const [paymentTerms, setPaymentTerms] = useState(
    'Setup 50% na aprovação + 50% na publicação. Mensalidade via Pix ou Boleto todo dia 10.',
  )
  const [internalHoursPerMonth, setInternalHoursPerMonth] = useState(8)

  const [generated, setGenerated] = useState<ProposalResponseData | null>(null)
  const [generating, setGenerating] = useState(false)
  const [copiedWa, setCopiedWa] = useState(false)

  const activeSet = useMemo(() => new Set(services), [services])

  const totals = useMemo(() => {
    const totalSetup =
      (activeSet.has('landing_page') ? setupLp : 0) +
      (activeSet.has('google_ads') ? setupAds : 0) +
      (activeSet.has('gbp') ? setupGbp : 0) +
      (activeSet.has('automation') ? setupAutomation : 0)

    const totalMonthlyAgency =
      (activeSet.has('google_ads') ? monthlyAdsFee : 0) +
      (activeSet.has('landing_page') ? monthlyLpHostingFee : 0) +
      (activeSet.has('gbp') ? monthlyGbpFee : 0) +
      (activeSet.has('automation') ? monthlyAutomationFee : 0)

    const totalDirectMonthly =
      (activeSet.has('google_ads') ? adSpendBudget : 0) + hostingMonthlyCost

    const firstMonthTotalClient =
      totalSetup + totalMonthlyAgency + totalDirectMonthly + domainYearlyCost

    const hourlyRate =
      internalHoursPerMonth > 0
        ? totalMonthlyAgency / internalHoursPerMonth
        : 0

    // ROI simulation
    const clicks =
      activeSet.has('google_ads') && estimatedCpc > 0
        ? Math.round(adSpendBudget / estimatedCpc)
        : 220
    const leads = Math.max(1, Math.round((clicks * lpConversionRate) / 100))
    const sales = Math.max(1, Math.round((leads * closeRate) / 100))
    const revenue = sales * avgTicket
    const totalClientInvestmentMonth = totalMonthlyAgency + totalDirectMonthly
    const roiMultiple =
      totalClientInvestmentMonth > 0
        ? revenue / totalClientInvestmentMonth
        : 0

    return {
      totalSetup,
      totalMonthlyAgency,
      totalDirectMonthly,
      firstMonthTotalClient,
      hourlyRate,
      clicks,
      leads,
      sales,
      revenue,
      roiMultiple,
    }
  }, [
    activeSet,
    setupLp,
    setupAds,
    setupGbp,
    setupAutomation,
    monthlyAdsFee,
    monthlyLpHostingFee,
    monthlyGbpFee,
    monthlyAutomationFee,
    adSpendBudget,
    hostingMonthlyCost,
    domainYearlyCost,
    internalHoursPerMonth,
    estimatedCpc,
    lpConversionRate,
    closeRate,
    avgTicket,
  ])

  const toggleService = (id: ServicePillar) => {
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
      `Proposta para ${clientName}: Setup ${formatBRL(totals.totalSetup)} + Mensalidade ${formatBRL(totals.totalMonthlyAgency)}`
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
            Precificador Completo, Simulador de ROI & Propostas
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Cobre tudo com transparência (Setup, Mensalidade, Verba Ads, Domínio e Hospedagem) e gere versão <strong>Sem Valor (Apresentação)</strong> ou <strong>Com Valores (Comercial)</strong>.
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
            Gerar Apresentação (Sem Valor)
          </button>

          <button
            type="button"
            onClick={() => handleGenerateProposal('commercial')}
            disabled={generating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <FileText className="h-3.5 w-3.5" />
            {generating ? 'Gerando...' : 'Gerar Proposta Comercial (Com Valores)'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Inputs & Pricing Calculator */}
        <div className="space-y-5 xl:col-span-6">
          {/* Client Info & Service Pillars */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                1. Dados do Prospect & Pilares Contratados
              </h2>
              {prospects.length > 0 && (
                <select
                  onChange={(e) => handleSelectProspect(e.target.value)}
                  defaultValue=""
                  className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-300"
                >
                  <option value="" disabled>
                    Puxar lead do Kanban...
                  </option>
                  {prospects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.company_name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nome da Empresa"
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

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {SERVICE_OPTIONS.map((srv) => {
                const selected = activeSet.has(srv.id)
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => toggleService(srv.id)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      selected
                        ? 'border-blue-500/50 bg-blue-500/10'
                        : 'border-zinc-800 bg-zinc-900/40 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-100">
                        {srv.label}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          selected ? 'bg-blue-400' : 'bg-zinc-600'
                        }`}
                      />
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                      {srv.desc}
                    </p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Complete Fee & Infrastructure Calculator */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <Calculator className="h-3.5 w-3.5 text-blue-400" />
              2. Precificação Completa (Sua Agência + Custos do Cliente)
            </div>

            {/* Setup & Monthly Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2.5 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3.5">
                <p className="text-[11px] font-semibold uppercase text-zinc-300">
                  A) Taxa Única de Implantação (Setup)
                </p>
                {activeSet.has('landing_page') && (
                  <label className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Landing Page (R$)</span>
                    <input
                      type="number"
                      value={setupLp}
                      onChange={(e) => setSetupLp(Number(e.target.value))}
                      className="w-24 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-right font-mono text-zinc-100"
                    />
                  </label>
                )}
                {activeSet.has('google_ads') && (
                  <label className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Setup Google Ads (R$)</span>
                    <input
                      type="number"
                      value={setupAds}
                      onChange={(e) => setSetupAds(Number(e.target.value))}
                      className="w-24 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-right font-mono text-zinc-100"
                    />
                  </label>
                )}
                {activeSet.has('gbp') && (
                  <label className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Otimização GBP (R$)</span>
                    <input
                      type="number"
                      value={setupGbp}
                      onChange={(e) => setSetupGbp(Number(e.target.value))}
                      className="w-24 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-right font-mono text-zinc-100"
                    />
                  </label>
                )}
                {activeSet.has('automation') && (
                  <label className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Setup Automação (R$)</span>
                    <input
                      type="number"
                      value={setupAutomation}
                      onChange={(e) => setSetupAutomation(Number(e.target.value))}
                      className="w-24 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-right font-mono text-zinc-100"
                    />
                  </label>
                )}
              </div>

              <div className="space-y-2.5 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3.5">
                <p className="text-[11px] font-semibold uppercase text-zinc-300">
                  B) Mensalidade da Agência (MRR)
                </p>
                {activeSet.has('google_ads') && (
                  <label className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Gestão Google Ads (R$)</span>
                    <input
                      type="number"
                      value={monthlyAdsFee}
                      onChange={(e) => setMonthlyAdsFee(Number(e.target.value))}
                      className="w-24 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-right font-mono text-zinc-100"
                    />
                  </label>
                )}
                {activeSet.has('landing_page') && (
                  <label className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Manutenção/SSL Site (R$)</span>
                    <input
                      type="number"
                      value={monthlyLpHostingFee}
                      onChange={(e) =>
                        setMonthlyLpHostingFee(Number(e.target.value))
                      }
                      className="w-24 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-right font-mono text-zinc-100"
                    />
                  </label>
                )}
                {activeSet.has('gbp') && (
                  <label className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Gestão Mensal GBP (R$)</span>
                    <input
                      type="number"
                      value={monthlyGbpFee}
                      onChange={(e) => setMonthlyGbpFee(Number(e.target.value))}
                      className="w-24 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-right font-mono text-zinc-100"
                    />
                  </label>
                )}
                {activeSet.has('automation') && (
                  <label className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Suporte Automação (R$)</span>
                    <input
                      type="number"
                      value={monthlyAutomationFee}
                      onChange={(e) =>
                        setMonthlyAutomationFee(Number(e.target.value))
                      }
                      className="w-24 rounded border border-zinc-800 bg-zinc-950 px-2 py-1 text-right font-mono text-zinc-100"
                    />
                  </label>
                )}
              </div>
            </div>

            {/* Client Pass-through Infra & Ad Spend */}
            <div className="grid grid-cols-1 gap-3 rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Verba Google Ads (Cliente/mês)
                </label>
                <input
                  type="number"
                  value={adSpendBudget}
                  onChange={(e) => setAdSpendBudget(Number(e.target.value))}
                  className="w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Domínio .com.br (Anual)
                </label>
                <input
                  type="number"
                  value={domainYearlyCost}
                  onChange={(e) => setDomainYearlyCost(Number(e.target.value))}
                  className="w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Hospedagem Externa (Mensal)
                </label>
                <input
                  type="number"
                  value={hostingMonthlyCost}
                  onChange={(e) => setHostingMonthlyCost(Number(e.target.value))}
                  className="w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
            </div>

            {/* Internal Solo-Founder Margin View */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 text-xs">
              <div>
                <span className="text-zinc-400">Seu ganho líquido/hora estimado </span>
                <span className="text-[11px] text-zinc-500">(uso interno):</span>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-zinc-400">
                  Horas/mês:
                  <input
                    type="number"
                    min={1}
                    value={internalHoursPerMonth}
                    onChange={(e) =>
                      setInternalHoursPerMonth(Math.max(1, Number(e.target.value)))
                    }
                    className="w-12 rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 text-center font-mono text-xs text-zinc-100"
                  />
                </label>
                <span className="font-mono font-semibold text-emerald-400">
                  {formatBRL(totals.hourlyRate)}/hora
                </span>
              </div>
            </div>
          </div>

          {/* ROI Simulator for Sales Meetings */}
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              3. Simulador de ROI para Reunião de Vendas
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  CPC Estimado (R$)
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
                  Conversão LP (%)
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
                  Ticket Médio (R$)
                </label>
                <input
                  type="number"
                  value={avgTicket}
                  onChange={(e) => setAvgTicket(Number(e.target.value))}
                  className="w-full rounded border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 text-center">
              <div>
                <p className="text-[10px] text-zinc-500">Cliques/mês</p>
                <p className="font-mono text-sm font-semibold text-zinc-100">
                  {totals.clicks}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">Leads WhatsApp</p>
                <p className="font-mono text-sm font-semibold text-blue-400">
                  ~{totals.leads}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">Vendas Est.</p>
                <p className="font-mono text-sm font-semibold text-emerald-400">
                  ~{totals.sales}
                </p>
              </div>
              <div>
                <p className="text-[10px] text-zinc-500">Retorno Bruto</p>
                <p className="font-mono text-sm font-semibold text-emerald-300">
                  {formatBRL(totals.revenue)}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Document Preview (Presentation vs Commercial) */}
        <div className="space-y-4 xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#111114] px-4 py-3">
            <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900 p-1">
              <button
                type="button"
                onClick={() => setMode('presentation')}
                className={`rounded-md px-3 py-1 text-xs font-medium ${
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
                className={`rounded-md px-3 py-1 text-xs font-medium ${
                  mode === 'commercial'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Proposta Comercial (Com Valores)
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
                    Texto WhatsApp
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
                    Salvar / Imprimir PDF
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Document Preview */}
          <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl">
            <div className="border-b border-zinc-800 border-t-4 border-t-blue-500 bg-[#141419] px-6 py-5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-400">
                {mode === 'presentation'
                  ? 'Apresentação Técnica & Escopo (Sem Valores)'
                  : 'Proposta Comercial Completa (Valores Discriminados)'}
              </span>
              <h2 className="mt-1 text-lg font-semibold text-zinc-50">
                {clientName || 'Cliente'} — {niche || 'Presença Digital'}
              </h2>
              <p className="text-xs text-zinc-400">
                {city || 'Brasil'} · Validade: {validityDays} dias
              </p>
            </div>

            <div className="space-y-5 p-6 text-xs leading-relaxed text-zinc-300">
              {activeSet.has('landing_page') && (
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-1">
                  <h3 className="font-semibold text-zinc-100">
                    1. Criação de Landing Page de Alta Conversão
                  </h3>
                  <p className="text-zinc-400">
                    • Design exclusivo na identidade visual da empresa e carregamento rápido no 4G/5G.<br />
                    • Copy focada em conversão, provas sociais e botão direto para WhatsApp.<br />
                    • Configuração de domínio próprio (.com.br), SSL/HTTPS, Google Tag Manager, GA4 e Meta Pixel.
                  </p>
                </div>
              )}

              {activeSet.has('google_ads') && (
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-1">
                  <h3 className="font-semibold text-zinc-100">
                    2. Gestão Estratégica de Google Ads (Rede de Pesquisa)
                  </h3>
                  <p className="text-zinc-400">
                    • Estruturação de campanhas 10/10 alinhadas aos serviços da página + lista de palavras negativas.<br />
                    • Rastreamento real de conversões (cliques no WhatsApp / formulários) e otimização semanal.
                  </p>
                </div>
              )}

              {activeSet.has('gbp') && (
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-1">
                  <h3 className="font-semibold text-zinc-100">
                    3. Otimização & Gestão de Google Meu Negócio (Maps)
                  </h3>
                  <p className="text-zinc-400">
                    • Otimização de categorias, descrição SEO local, link com UTM, fotos e QR Code de avaliação 5★.
                  </p>
                </div>
              )}

              {activeSet.has('automation') && (
                <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-1">
                  <h3 className="font-semibold text-zinc-100">
                    4. Automação & Atendimento Inteligente
                  </h3>
                  <p className="text-zinc-400">
                    • Integração de leads para CRM/planilha e fluxo de resposta rápida no WhatsApp.
                  </p>
                </div>
              )}

              {/* Cronograma e Responsabilidades */}
              <div className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-4 space-y-1">
                <h3 className="font-semibold text-zinc-100">
                  Cronograma & Responsabilidades
                </h3>
                <p className="text-zinc-400">
                  • Semanas 1-3: Coleta de acessos/fotos → Desenvolvimento e integrações → Lançamento e otimização.<br />
                  • Responsabilidade do cliente: Atendimento ágil no WhatsApp, pagamento direto da verba ao Google, domínio e hospedagem.
                </p>
              </div>

              {/* Projeção ROI */}
              <div className="rounded-lg border border-blue-500/20 bg-blue-500/5 p-4">
                <h3 className="font-semibold text-blue-300">
                  Projeção Estimada de Retorno
                </h3>
                <p className="mt-1 text-zinc-300">
                  ~{totals.clicks} cliques/mês → ~{totals.leads} leads no WhatsApp → ~{totals.sales} atendimentos/vendas ({formatBRL(totals.revenue)} estimados/mês · ROI de {totals.roiMultiple.toFixed(1)}x).
                </p>
              </div>

              {/* Financial Block ONLY in commercial mode */}
              {mode === 'commercial' && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-3">
                  <h3 className="text-sm font-semibold text-emerald-300">
                    Investimento Discriminado (Transparência Total)
                  </h3>
                  <div className="space-y-1.5 font-mono text-xs">
                    <div className="flex justify-between">
                      <span className="text-zinc-300">Setup Único (Implantação):</span>
                      <span className="font-semibold text-zinc-100">
                        {formatBRL(totals.totalSetup)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-zinc-300">Mensalidade Agência (Recorrente):</span>
                      <span className="font-semibold text-zinc-100">
                        {formatBRL(totals.totalMonthlyAgency)}/mês
                      </span>
                    </div>
                    {activeSet.has('google_ads') && (
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Verba de Anúncios (direto ao Google):</span>
                        <span className="text-zinc-200">
                          {formatBRL(adSpendBudget)}/mês
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between">
                      <span className="text-zinc-400">Domínio (.com.br — pago ao registro):</span>
                      <span className="text-zinc-200">
                        {formatBRL(domainYearlyCost)}/ano
                      </span>
                    </div>
                    {hostingMonthlyCost > 0 && (
                      <div className="flex justify-between">
                        <span className="text-zinc-400">Hospedagem / Servidor:</span>
                        <span className="text-zinc-200">
                          {formatBRL(hostingMonthlyCost)}/mês
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="border-t border-emerald-500/20 pt-2.5 flex justify-between text-xs font-semibold text-emerald-300">
                    <span>Total Estimado Mês 1 (Setup + Mensalidade + Infra):</span>
                    <span className="font-mono">
                      {formatBRL(totals.firstMonthTotalClient)}
                    </span>
                  </div>

                  <div className="pt-1">
                    <label className="mb-1 block text-[11px] text-zinc-400">
                      Condições de Pagamento (editável para o PDF):
                    </label>
                    <input
                      type="text"
                      value={paymentTerms}
                      onChange={(e) => setPaymentTerms(e.target.value)}
                      className="w-full rounded border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-200"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
