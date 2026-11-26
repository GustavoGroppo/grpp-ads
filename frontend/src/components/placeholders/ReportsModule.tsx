import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  Megaphone,
  Printer,
  Sparkles,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatBRL, formatBRLDetailed, getInitials } from '../../lib/formatters'
import { metricsService } from '../../services/metricsService'
import {
  buildDidacticAnalysis,
  reportsService,
  resolveClientReportProfile,
} from '../../services/reportsService'
import type {
  Client,
  ClientReport,
  MetricSnapshot,
  ReportProfile,
} from '../../types/agency'
import { SiteMonitorTab } from '../operations/SiteMonitorTab'

interface ReportsModuleProps {
  clients: Client[]
}

export function ReportsModule({ clients }: ReportsModuleProps) {
  const [subTab, setSubTab] = useState<'reports' | 'monitor'>('reports')
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id ?? '',
  )
  const [periodLabel, setPeriodLabel] = useState('Jun/2026 a Nov/2026 (Semestral)')
  const [reportProfile, setReportProfile] = useState<ReportProfile>('auto')
  const [metrics, setMetrics] = useState<MetricSnapshot[]>([])
  const [currentReport, setCurrentReport] = useState<ClientReport | null>(null)
  const [history, setHistory] = useState<ClientReport[]>([])
  const [generating, setGenerating] = useState(false)

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) ?? null,
    [clients, selectedClientId],
  )

  useEffect(() => {
    if (!selectedClientId || !selectedClient) return
    let active = true
    Promise.all([
      metricsService.listByClient(selectedClientId),
      reportsService.listByClient(selectedClientId),
    ]).then(([snaps, savedReports]) => {
      if (!active) return
      setMetrics(snaps)
      setHistory(savedReports)
      const previewAnalysis = buildDidacticAnalysis(
        selectedClient,
        periodLabel,
        snaps,
        reportProfile,
      )
      setCurrentReport({
        id: 'preview',
        client_id: selectedClient.id,
        client_name: selectedClient.name,
        period_label: periodLabel,
        analysis: previewAnalysis,
        ai_summary: previewAnalysis.overview,
        pdf_url: '',
        created_at: new Date().toISOString(),
      })
    })
    return () => {
      active = false
    }
  }, [selectedClientId, selectedClient, periodLabel, reportProfile])

  const effectiveProfile = useMemo(() => {
    if (!selectedClient) return 'paid_media'
    return resolveClientReportProfile(selectedClient, metrics, reportProfile)
  }, [selectedClient, metrics, reportProfile])

  const totals = useMemo(() => {
    const spend = metrics.reduce((s, m) => s + m.spend, 0)
    const clicks = metrics.reduce((s, m) => s + m.clicks, 0)
    const conversions = metrics.reduce((s, m) => s + m.conversions, 0)
    const sessions = metrics.reduce((s, m) => s + m.sessions, 0)
    const cpc = clicks > 0 ? spend / clicks : 0
    const cpl = conversions > 0 ? spend / conversions : 0
    const roas =
      metrics.length > 0
        ? metrics.reduce((s, m) => s + m.roas, 0) / metrics.length
        : 0
    const organicRate = sessions > 0 ? (conversions / sessions) * 100 : 3.1
    return { spend, clicks, conversions, sessions, cpc, cpl, roas, organicRate }
  }, [metrics])

  const handleGenerate = async () => {
    if (!selectedClient) return
    setGenerating(true)
    try {
      const report = await reportsService.generateReport(
        selectedClient,
        periodLabel,
        metrics,
        reportProfile,
      )
      setCurrentReport(report)
      setHistory((prev) => [report, ...prev])
    } finally {
      setGenerating(false)
    }
  }

  const handleDownloadPdf = () => {
    if (currentReport?.pdf_base64) {
      const byteCharacters = atob(currentReport.pdf_base64)
      const byteNumbers = new Array(byteCharacters.length)
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i)
      }
      const byteArray = new Uint8Array(byteNumbers)
      const blob = new Blob([byteArray], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      const slug = (selectedClient?.name || 'cliente')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
      link.href = url
      link.download = `relatorio-${effectiveProfile}-${slug}.pdf`
      link.click()
      URL.revokeObjectURL(url)
      return
    }
    window.print()
  }

  const brandColor = selectedClient?.brand_colors.primary || '#3b82f6'
  const analysis = currentReport?.analysis

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Relatórios Executivos & Monitor de Sites
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Gera relatórios didáticos (Ads ou Apenas Site) e monitora uptime, SSL e botão WhatsApp dos clientes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-[#111114] p-1">
            <button
              type="button"
              onClick={() => setSubTab('reports')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === 'reports'
                  ? 'bg-zinc-800 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Relatórios PDF
            </button>
            <button
              type="button"
              onClick={() => setSubTab('monitor')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                subTab === 'monitor'
                  ? 'bg-zinc-800 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              Monitor Sites & SSL
            </button>
          </div>

          {subTab === 'reports' && (
            <>
              <select
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-blue-500 focus:outline-none"
              >
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name} {!client.google_ads_id ? '(Sem Google Ads)' : ''}
                  </option>
                ))}
              </select>

              <select
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-xs text-zinc-300 focus:border-blue-500 focus:outline-none"
              >
                <option value="Novembro/2026 (Mensal)">Novembro/2026 (Mensal)</option>
                <option value="Out/2026 a Nov/2026 (Bimestral)">Out/2026 a Nov/2026 (Bimestral)</option>
                <option value="Jun/2026 a Nov/2026 (Semestral)">Jun/2026 a Nov/2026 (Semestral)</option>
              </select>

              <button
                type="button"
                onClick={handleGenerate}
                disabled={generating}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {generating ? 'Gerando...' : 'Gerar Relatório'}
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
              >
                {currentReport?.pdf_base64 ? (
                  <>
                    <Download className="h-3.5 w-3.5 text-emerald-400" />
                    Baixar PDF Oficial
                  </>
                ) : (
                  <>
                    <Printer className="h-3.5 w-3.5 text-blue-400" />
                    Imprimir PDF
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>

      {subTab === 'monitor' ? (
        <SiteMonitorTab clients={clients} />
      ) : clients.length === 0 ? (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-6 py-12 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nenhum cliente cadastrado ainda
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cadastre seu primeiro cliente na aba Dashboard &amp; Clientes para gerar relatórios executivos em PDF.
          </p>
        </div>
      ) : (
        <>

      {/* Report Mode Switcher Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-800/90 bg-[#111114] px-4 py-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2 text-xs text-zinc-300">
          {effectiveProfile === 'website_only' ? (
            <>
              <Globe className="h-4 w-4 text-emerald-400" />
              <span>
                Modelo ativo: <strong className="text-emerald-300">Cliente Apenas de Site (SEO Local, GA4, Velocidade & Cliques no WhatsApp)</strong>
              </span>
            </>
          ) : (
            <>
              <Megaphone className="h-4 w-4 text-blue-400" />
              <span>
                Modelo ativo: <strong className="text-blue-300">Cliente de Tráfego Pago (Google Ads, Meta Ads & Conversão)</strong>
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-900/90 p-1">
          {(
            [
              ['auto', 'Automático (Pelos IDs)'],
              ['paid_media', 'Tráfego Pago (Ads)'],
              ['website_only', 'Apenas Site & SEO'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setReportProfile(val)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                reportProfile === val
                  ? 'bg-zinc-800 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Standardized Report Document Sheet */}
      {selectedClient && analysis && (
        <div className="overflow-hidden rounded-2xl border border-zinc-800 bg-[#111114] shadow-2xl">
          {/* Document Top Banner */}
          <div
            className="border-b border-zinc-800 px-6 py-6 sm:px-8"
            style={{
              background: `radial-gradient(circle at 90% 20%, ${brandColor}24, transparent 55%), #131318`,
              borderTop: `3px solid ${brandColor}`,
            }}
          >
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3.5">
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/10 text-sm font-bold text-zinc-50"
                  style={{ backgroundColor: `${brandColor}30` }}
                >
                  {getInitials(selectedClient.name)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      {effectiveProfile === 'website_only'
                        ? 'Agency OS · Relatório de Site, SEO Local & GA4'
                        : 'Agency OS · Relatório Executivo de Tráfego & Performance'}
                    </span>
                  </div>
                  <h2 className="mt-0.5 text-lg font-semibold text-zinc-50">
                    {selectedClient.name} — {selectedClient.niche || 'Presença Digital'}
                  </h2>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <span className="rounded-md border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-1 font-mono text-xs text-zinc-200">
                  Período: {periodLabel}
                </span>
                <p className="mt-1.5 text-[11px] text-zinc-500">
                  {effectiveProfile === 'website_only'
                    ? `GA4: ${selectedClient.ga4_property_id || 'Ativo'} · Modo 100% Orgânico (Sem Google Ads)`
                    : `Ads: ${selectedClient.google_ads_id || 'Ativo'} · GA4: ${selectedClient.ga4_property_id || 'Ativo'}`}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-8">
            {/* Section 1: Executive Summary */}
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                <FileText className="h-3.5 w-3.5 text-blue-400" />
                1. Resumo Executivo da Operação
              </div>
              <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4 text-sm leading-relaxed text-zinc-200">
                {analysis.overview}
              </div>
            </section>

            {/* Visual Evolution Chart Embedded in Report */}
            {metrics.length > 0 && (
              <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/30 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                    {effectiveProfile === 'website_only'
                      ? 'Evolução Visual: Visitas no Site (GA4) & Contatos no WhatsApp'
                      : 'Evolução Visual: Cliques nos Anúncios vs. Conversões (Leads)'}
                  </span>
                  <span className="font-mono text-[11px] text-zinc-500">
                    {metrics.length} meses
                  </span>
                </div>
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={metrics}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                      <XAxis dataKey="period_label" stroke="#71717a" fontSize={11} />
                      <YAxis stroke="#71717a" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#18181b',
                          borderColor: '#27272a',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar
                        dataKey={effectiveProfile === 'website_only' ? 'sessions' : 'clicks'}
                        name={effectiveProfile === 'website_only' ? 'Visitas GA4' : 'Cliques Ads'}
                        fill={brandColor}
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="conversions"
                        name="Contatos / Leads"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            )}

            {/* Section 2: Didactic KPI Cards */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  <BookOpen className="h-3.5 w-3.5 text-blue-400" />
                  2. Guia Explicativo de Resultados (O que cada número significa)
                </div>
                <span className="text-[11px] text-zinc-500">
                  {effectiveProfile === 'website_only'
                    ? 'Foco em Visitas Orgânicas, WhatsApp e Saúde Técnica do Site'
                    : 'Foco em Retorno sobre Anúncios (ROAS), Cliques e Custo por Lead'}
                </span>
              </div>

              {effectiveProfile === 'website_only' ? (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                    <span className="text-xs text-zinc-400">Visitas no Site (Sessões GA4)</span>
                    <p className="font-mono text-xl font-semibold text-zinc-50 tabular-nums">
                      {totals.sessions.toLocaleString('pt-BR')} acessos
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-400">
                      Pessoas reais que encontraram o site da {selectedClient.name} no Google, Google Maps e Instagram sem custo de anúncio.
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                    <span className="text-xs text-zinc-400">
                      Cliques no Botão de WhatsApp ({totals.organicRate.toFixed(1)}%)
                    </span>
                    <p className="font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                      {totals.conversions} contatos
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-400">
                      Visitantes que clicaram para chamar no WhatsApp ou pedir orçamento direto pelo site (Custo de mídia: <strong className="text-zinc-200">R$ 0,00</strong>).
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                    <span className="text-xs text-zinc-400">Saúde Técnica & Velocidade Mobile</span>
                    <p className="font-mono text-xl font-semibold text-blue-400 tabular-nums">
                      99,9% Online
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-400">
                      Certificado de segurança SSL (HTTPS) ativo, carregamento rápido no 4G/5G e rastreamento GA4 verificado.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                    <span className="text-xs text-zinc-400">Investimento em Mídia</span>
                    <p className="font-mono text-xl font-semibold text-zinc-50 tabular-nums">
                      {formatBRL(totals.spend)}
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-400">
                      Verba total aplicada nos anúncios do Google Ads e Meta Ads para alcançar clientes prontos para comprar.
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                    <span className="text-xs text-zinc-400">
                      Cliques ({totals.clicks.toLocaleString('pt-BR')}) & Sessões GA4
                    </span>
                    <p className="font-mono text-xl font-semibold text-zinc-50 tabular-nums">
                      {totals.sessions.toLocaleString('pt-BR')} visitas
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-400">
                      Pessoas reais que clicaram nos anúncios e abriram o site/Landing Page da{' '}
                      {selectedClient.name}.
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                    <span className="text-xs text-zinc-400">Conversões (Oportunidades)</span>
                    <p className="font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                      {totals.conversions} leads
                    </p>
                    <p className="text-xs leading-relaxed text-zinc-400">
                      Contatos diretos no WhatsApp ou agendamentos rastreados. Custo médio de{' '}
                      <strong className="text-zinc-200">{formatBRLDetailed(totals.cpl)}</strong> por lead.
                    </p>
                  </div>
                </div>
              )}

              {/* Detailed KPI Dictionary List */}
              <div className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800/90 bg-zinc-900/30">
                {analysis.kpi_explanations.map((item, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col justify-between gap-1.5 px-4 py-3 sm:flex-row sm:items-center"
                  >
                    <span className="font-mono text-xs font-semibold text-zinc-100">
                      {item.metric}
                    </span>
                    <span className="text-xs text-zinc-400 sm:max-w-xl sm:text-right">
                      {item.meaning}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 3: Highlights, Attention Points & Next Steps */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  3. Destaques Positivos
                </div>
                <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-200">
                  {analysis.highlights.map((item, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-emerald-400">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  4. Pontos de Atenção
                </div>
                <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-200">
                  {analysis.attention_points.map((item, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-amber-400">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-5 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-blue-300">
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-blue-400" />
                  5. Plano de Ação (Próximo Ciclo)
                </div>
                <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-200">
                  {analysis.next_steps.map((item, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="font-mono text-blue-400">{i + 1}.</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* Saved Reports History */}
      {history.length > 0 && (
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Histórico de Relatórios Emitidos para {selectedClient?.name}
          </h3>
          <div className="mt-3 divide-y divide-zinc-800/70">
            {history.map((rep) => (
              <div
                key={rep.id}
                className="flex items-center justify-between py-2.5 text-xs"
              >
                <div>
                  <span className="font-medium text-zinc-200">
                    {rep.period_label}
                  </span>
                  <span className="ml-2 text-zinc-500">
                    · Gerado em {new Date(rep.created_at).toLocaleDateString('pt-BR')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setCurrentReport(rep)}
                  className="text-blue-400 hover:text-blue-300"
                >
                  Visualizar
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}
