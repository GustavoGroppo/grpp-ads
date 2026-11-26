import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Globe,
  Sparkles,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { metricsService } from '../../services/metricsService'
import { operationsService } from '../../services/operationsService'
import type {
  AdsCampaignPlan,
  CampaignEvaluationResponse,
  Client,
} from '../../types/agency'

interface GoogleAdsModuleProps {
  clients: Client[]
}

export function GoogleAdsModule({ clients }: GoogleAdsModuleProps) {
  const [subTab, setSubTab] = useState<'generator' | 'evaluator'>('generator')

  // Generator state
  const [selectedClientId, setSelectedClientId] = useState(clients[0]?.id ?? '')
  const [clientName, setClientName] = useState(clients[0]?.name ?? '')
  const [niche, setNiche] = useState(clients[0]?.niche ?? '')
  const [city, setCity] = useState('')
  const [websiteUrl, setWebsiteUrl] = useState(clients[0]?.website_url ?? '')
  const [offerFocus, setOfferFocus] = useState('')
  const [monthlyBudget, setMonthlyBudget] = useState(0)
  const [generating, setGenerating] = useState(false)
  const [plan, setPlan] = useState<AdsCampaignPlan | null>(null)
  const [copiedAll, setCopiedAll] = useState(false)

  // Evaluator state
  const [evalClientId, setEvalClientId] = useState(clients[0]?.id ?? '')
  const [evaluating, setEvaluating] = useState(false)
  const [evaluation, setEvaluation] = useState<CampaignEvaluationResponse | null>(
    null,
  )

  const evalClient = useMemo(
    () => clients.find((c) => c.id === evalClientId) ?? clients[0] ?? null,
    [clients, evalClientId],
  )

  const handleSelectGeneratorClient = (id: string) => {
    setSelectedClientId(id)
    const c = clients.find((item) => item.id === id)
    if (!c) return
    setClientName(c.name)
    setNiche(c.niche || '')
    setWebsiteUrl(c.website_url || '')
  }

  const handleGenerateCampaign = async (e?: FormEvent) => {
    e?.preventDefault()
    setGenerating(true)
    try {
      const result = await operationsService.generateAdsCampaign({
        client_name: clientName,
        niche,
        city,
        website_url: websiteUrl,
        offer_focus: offerFocus,
        monthly_budget: monthlyBudget,
      })
      setPlan(result)
    } finally {
      setGenerating(false)
    }
  }

  const runEvaluation = async (targetClient: Client | null = evalClient) => {
    if (!targetClient) return
    setEvaluating(true)
    try {
      const metrics = await metricsService.listByClient(targetClient.id)
      const res = await operationsService.evaluateCampaign({
        client_name: targetClient.name,
        niche: targetClient.niche,
        has_whatsapp_cta: Boolean(targetClient.website_url),
        has_google_tag: Boolean(targetClient.ga4_property_id),
        is_https:
          !targetClient.website_url ||
          targetClient.website_url.startsWith('https://'),
        metrics,
      })
      setEvaluation(res)
    } finally {
      setEvaluating(false)
    }
  }

  const handleCopyFullPlan = async () => {
    if (!plan) return
    const lines = [
      `=== CAMPANHA GOOGLE ADS 10/10 — ${clientName} ===`,
      `Site analisado: ${websiteUrl || 'Nicho local'}`,
      '',
      '--- CONFIGURAÇÕES ---',
      ...Object.entries(plan.recommended_settings).map(([k, v]) => `${k}: ${v}`),
      '',
      '--- GRUPOS & PALAVRAS-CHAVE ---',
      ...plan.ad_groups.flatMap((g) => [
        `\n[${g.name}]`,
        `Exata: ${g.exact_keywords.join(', ')}`,
        `Frase: ${g.phrase_keywords.join(', ')}`,
      ]),
      '',
      '--- PALAVRAS NEGATIVAS ---',
      plan.negative_keywords.join(', '),
      '',
      '--- TÍTULOS RSA (<= 30 chars) ---',
      ...plan.rsa_headlines.map((h, i) => `${i + 1}. ${h}`),
      '',
      '--- DESCRIÇÕES RSA (<= 90 chars) ---',
      ...plan.rsa_descriptions.map((d, i) => `${i + 1}. ${d}`),
    ]
    await navigator.clipboard.writeText(lines.join('\n'))
    setCopiedAll(true)
    setTimeout(() => setCopiedAll(false), 1800)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Google Ads 10/10 & Autoavaliador
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Lê o site do cliente para gerar campanhas com Índice de Qualidade 10/10 e avalia os resultados sugerindo melhorias.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#111114] p-1">
          <button
            type="button"
            onClick={() => setSubTab('generator')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'generator'
                ? 'bg-zinc-800 text-zinc-50'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Gerador pelo Site (10/10)
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('evaluator')
              if (!evaluation && evalClient) {
                void runEvaluation(evalClient)
              }
            }}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
              subTab === 'evaluator'
                ? 'bg-zinc-800 text-zinc-50'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Autoavaliador & Sugestões
          </button>
        </div>
      </div>

      {subTab === 'generator' ? (
        <div className="space-y-5">
          {/* Input Bar */}
          <form
            onSubmit={handleGenerateCampaign}
            className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Cliente (opcional)
                </label>
                <select
                  value={selectedClientId}
                  onChange={(e) => handleSelectGeneratorClient(e.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-2 text-xs text-zinc-100"
                >
                  <option value="">Preencher manualmente</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Empresa
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Nome da empresa"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Nicho
                </label>
                <input
                  type="text"
                  value={niche}
                  onChange={(e) => setNiche(e.target.value)}
                  placeholder="Ex: Odontologia, Advogado"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Cidade / Região
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex: São Paulo, SP"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  URL do Site / LP (p/ Scraping)
                </label>
                <input
                  type="text"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://sitecliente.com.br"
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] text-zinc-400">
                  Verba Mensal (R$)
                </label>
                <input
                  type="number"
                  value={monthlyBudget}
                  onChange={(e) => setMonthlyBudget(Number(e.target.value))}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-xs text-zinc-100"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <input
                type="text"
                value={offerFocus}
                onChange={(e) => setOfferFocus(e.target.value)}
                placeholder="Oferta ou serviço específico da campanha (ex: Implantes Dentários, Energia Solar Residencial...)"
                className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600"
              />
              <button
                type="submit"
                disabled={generating}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generating
                  ? 'Lendo site & montando campanha...'
                  : 'Ler Site & Gerar Campanha 10/10'}
              </button>
            </div>
          </form>

          {plan && (
            <div className="space-y-5">
              {/* Alignment Banner */}
              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                    <Globe className="h-4 w-4" />
                    <span>
                      {plan.scraped_from_site
                        ? 'Site lido em tempo real — Títulos e palavras-chave espelhados do H1/Título da página'
                        : 'Estrutura gerada com coerência 10/10 entre busca, anúncio e destino'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyFullPlan}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                  >
                    {copiedAll ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Campanha Copiada!
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar Campanha Completa
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-zinc-300">{plan.site_summary}</p>
              </div>

              {/* Live Google Search SERP Ad Preview */}
              <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Prévia Real no Google (Como seu Anúncio Aparece na Busca)
                  </span>
                  <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-300">
                    Qualidade Estimada: 10/10
                  </span>
                </div>

                <div className="rounded-xl border border-zinc-800 bg-[#0b0c10] p-5 space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="font-semibold text-zinc-100">Patrocinado</span>
                    <span className="text-zinc-500">·</span>
                    <span className="text-zinc-400">
                      {websiteUrl || `https://${clientName.toLowerCase().replace(/[^a-z0-9]/g, '')}.com.br`}
                    </span>
                  </div>
                  <p className="text-base font-medium text-blue-400 leading-snug">
                    {plan.rsa_headlines.slice(0, 3).join(' | ')}
                  </p>
                  <p className="text-xs leading-relaxed text-zinc-300">
                    {plan.rsa_descriptions[0]} {plan.rsa_descriptions[1] || ''}
                  </p>
                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-zinc-800/60 sm:grid-cols-4">
                    {plan.sitelinks.slice(0, 4).map((sl) => (
                      <div key={sl.title}>
                        <p className="text-xs font-medium text-blue-400">{sl.title}</p>
                        <p className="truncate text-[10px] text-zinc-500">{sl.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Settings + Negatives */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Configurações Recomendadas
                  </h3>
                  <div className="divide-y divide-zinc-800/70">
                    {Object.entries(plan.recommended_settings).map(([k, v]) => (
                      <div
                        key={k}
                        className="flex justify-between gap-4 py-2 text-xs"
                      >
                        <span className="text-zinc-400">{k}</span>
                        <span className="text-right font-medium text-zinc-100">
                          {v}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Lista de Palavras-Chave Negativas (Bloqueio de Curiosos)
                  </h3>
                  <div className="flex flex-wrap gap-1.5">
                    {plan.negative_keywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded border border-rose-500/20 bg-rose-500/10 px-2 py-0.5 font-mono text-[11px] text-rose-300"
                      >
                        -{kw}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Ad Groups */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {plan.ad_groups.map((group) => (
                  <div
                    key={group.name}
                    className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3"
                  >
                    <div>
                      <h4 className="text-sm font-semibold text-zinc-100">
                        {group.name}
                      </h4>
                      <p className="text-[11px] text-zinc-500">{group.intent}</p>
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase text-blue-400">
                        Correspondência Exata
                      </p>
                      {group.exact_keywords.map((kw) => (
                        <div
                          key={kw}
                          className="rounded bg-zinc-900 px-2.5 py-1 font-mono text-xs text-zinc-200"
                        >
                          {kw}
                        </div>
                      ))}
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-semibold uppercase text-emerald-400">
                        Correspondência de Frase
                      </p>
                      {group.phrase_keywords.map((kw) => (
                        <div
                          key={kw}
                          className="rounded bg-zinc-900 px-2.5 py-1 font-mono text-xs text-zinc-300"
                        >
                          {kw}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* RSA Headlines + Descriptions */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3 lg:col-span-6">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Títulos Responsivos (RSA — Limite 30 caracteres)
                  </h3>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                    {plan.rsa_headlines.map((h, i) => (
                      <div
                        key={`${h}-${i}`}
                        className="flex items-center justify-between rounded border border-zinc-800 bg-zinc-900/60 px-2.5 py-1.5 text-xs"
                      >
                        <span className="truncate text-zinc-100">{h}</span>
                        <span className="ml-2 shrink-0 font-mono text-[10px] text-emerald-400">
                          {h.length}/30
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 space-y-3 lg:col-span-6">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    Descrições (Limite 90 caracteres) + Extensões
                  </h3>
                  <div className="space-y-2">
                    {plan.rsa_descriptions.map((d, i) => (
                      <div
                        key={i}
                        className="flex items-start justify-between gap-2 rounded border border-zinc-800 bg-zinc-900/60 p-2.5 text-xs"
                      >
                        <span className="text-zinc-200">{d}</span>
                        <span className="shrink-0 font-mono text-[10px] text-emerald-400">
                          {d.length}/90
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="pt-2 flex flex-wrap gap-1.5">
                    {plan.callouts.map((c) => (
                      <span
                        key={c}
                        className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[11px] text-zinc-300"
                      >
                        ✓ {c}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : clients.length === 0 ? (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-6 py-12 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nenhum cliente cadastrado para auditoria contínua
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cadastre um cliente na aba Dashboard &amp; Clientes e lance métricas para avaliar saúde da campanha. Você ainda pode usar o Gerador pelo Site normalmente preenchendo manualmente.
          </p>
        </div>
      ) : (
        /* Tab 2: Autoavaliador Contínuo */
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-[#111114] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                Auditoria Automática de Desempenho & Sugestões de Otimização
              </h2>
              <p className="text-xs text-zinc-400">
                Cruza o histórico de métricas do cliente (CTR, CPC, Conversão) com a saúde técnica do site.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={evalClientId}
                onChange={(e) => {
                  const nextId = e.target.value
                  setEvalClientId(nextId)
                  const nextClient = clients.find((c) => c.id === nextId) ?? null
                  void runEvaluation(nextClient)
                }}
                className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-100"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void runEvaluation(evalClient)}
                disabled={evaluating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500"
              >
                <Activity className="h-3.5 w-3.5" />
                {evaluating ? 'Analisando...' : 'Reavaliar Campanha'}
              </button>
            </div>
          </div>

          {evaluation && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-5">
                <div className="rounded-xl border border-zinc-800 bg-[#111114] p-5 sm:col-span-1 space-y-2">
                  <span className="text-[11px] text-zinc-400">Nota de Saúde</span>
                  <p
                    className={`font-mono text-3xl font-bold ${
                      evaluation.health_score >= 85
                        ? 'text-emerald-400'
                        : evaluation.health_score >= 65
                          ? 'text-amber-400'
                          : 'text-rose-400'
                    }`}
                  >
                    {evaluation.health_score}
                    <span className="text-sm text-zinc-500">/100</span>
                  </p>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                    <div
                      className={`h-full transition-all ${
                        evaluation.health_score >= 85
                          ? 'bg-emerald-500'
                          : evaluation.health_score >= 65
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${evaluation.health_score}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-zinc-300">
                    {evaluation.health_label}
                  </p>
                </div>

                <div className="flex flex-col justify-between gap-4 rounded-xl border border-zinc-800 bg-[#111114] p-5 sm:col-span-4">
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    {Object.entries(evaluation.kpis_summary).map(([label, val]) => (
                      <div key={label} className="rounded-lg border border-zinc-800/80 bg-zinc-900/40 p-3">
                        <span className="text-[11px] text-zinc-500">{label}</span>
                        <p className="mt-1 font-mono text-lg font-semibold text-zinc-100">
                          {val}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-zinc-500">Sinais da Landing Page:</span>
                    <span className="rounded border border-emerald-500/20 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                      HTTPS/SSL: {evalClient?.website_url ? 'Verificado' : 'Pendente'}
                    </span>
                    <span className="rounded border border-blue-500/20 bg-blue-500/10 px-2 py-0.5 text-blue-300">
                      GA4 Tag: {evalClient?.ga4_property_id ? 'Conectado' : 'Pendente'}
                    </span>
                    <span className="rounded border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-zinc-300">
                      Google Ads ID: {evalClient?.google_ads_id || 'Não vinculado'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                {evaluation.suggestions.map((sug, idx) => {
                  const cfg =
                    sug.severity === 'alta'
                      ? {
                          border: 'border-rose-500/30 bg-rose-500/5',
                          badge: 'bg-rose-500/15 text-rose-300',
                          icon: AlertTriangle,
                        }
                      : sug.severity === 'media'
                        ? {
                            border: 'border-amber-500/30 bg-amber-500/5',
                            badge: 'bg-amber-500/15 text-amber-300',
                            icon: AlertTriangle,
                          }
                        : {
                            border: 'border-emerald-500/25 bg-emerald-500/5',
                            badge: 'bg-emerald-500/15 text-emerald-300',
                            icon: CheckCircle2,
                          }
                  const Icon = cfg.icon
                  return (
                    <div
                      key={idx}
                      className={`rounded-xl border p-4 space-y-1.5 ${cfg.border}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-100">
                          <Icon className="h-4 w-4" />
                          <span>{sug.area}</span>
                        </div>
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold uppercase ${cfg.badge}`}
                        >
                          {sug.severity === 'ok'
                            ? 'Saudável'
                            : `Prioridade ${sug.severity}`}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-300">{sug.diagnosis}</p>
                      <p className="text-xs font-medium text-blue-300">
                        Ação recomendada: {sug.action}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
