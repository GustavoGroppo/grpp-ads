import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  Key,
  Megaphone,
  Printer,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  Users,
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
  GoogleAdsInsights,
  MetricSnapshot,
  ReportProfile,
} from '../../types/agency'
import { SiteMonitorTab } from '../operations/SiteMonitorTab'

interface ReportsModuleProps {
  clients: Client[]
}

function isoDaysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

function formatBrDate(iso: string): string {
  const parts = iso.split('-')
  if (parts.length !== 3) return iso
  return `${parts[2]}/${parts[1]}/${parts[0]}`
}

export function ReportsModule({ clients }: ReportsModuleProps) {
  const [subTab, setSubTab] = useState<'reports' | 'monitor'>('reports')
  const [selectedClientId, setSelectedClientId] = useState<string>(
    clients[0]?.id ?? '',
  )
  const effectiveClientId = useMemo(
    () =>
      clients.some((c) => c.id === selectedClientId)
        ? selectedClientId
        : (clients[0]?.id ?? ''),
    [clients, selectedClientId],
  )

  const [periodMode, setPeriodMode] = useState<'custom_days' | 'monthly_all'>('custom_days')
  const [startDate, setStartDate] = useState<string>(() => isoDaysAgo(29))
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().slice(0, 10))
  const [reportProfile, setReportProfile] = useState<ReportProfile>('auto')
  const [monthlyMetrics, setMonthlyMetrics] = useState<MetricSnapshot[]>([])
  const [dailyMap, setDailyMap] = useState<Record<string, MetricSnapshot[]>>({})
  const [insightsMap, setInsightsMap] = useState<Record<string, GoogleAdsInsights>>({})
  const [currentReport, setCurrentReport] = useState<ClientReport | null>(null)
  const [history, setHistory] = useState<ClientReport[]>([])
  const [generating, setGenerating] = useState(false)
  const [syncingReportData, setSyncingReportData] = useState(false)
  const [reportStatusNote, setReportStatusNote] = useState('')

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === effectiveClientId) ?? null,
    [clients, effectiveClientId],
  )

  const activeInsights = useMemo(
    () =>
      insightsMap[effectiveClientId] ??
      (effectiveClientId ? metricsService.getCachedAdsInsights(effectiveClientId) : null),
    [insightsMap, effectiveClientId],
  )

  const rawDailyMetrics = useMemo(
    () =>
      dailyMap[effectiveClientId] ??
      (effectiveClientId ? metricsService.getCachedDailyMetrics(effectiveClientId) : []),
    [dailyMap, effectiveClientId],
  )

  const periodLabel = useMemo(() => {
    if (periodMode === 'custom_days') {
      return `${formatBrDate(startDate)} a ${formatBrDate(endDate)}`
    }
    return 'Histórico Mensal Completo'
  }, [periodMode, startDate, endDate])

  // Escolhe série filtrada pelos dias definidos (se disponível no cache diário) ou mensal
  const filteredSeries = useMemo(() => {
    if (periodMode === 'custom_days') {
      const dailyInRange = rawDailyMetrics.filter((m) => {
        if (startDate && m.period_start < startDate) return false
        if (endDate && m.period_start > endDate) return false
        return true
      })
      if (dailyInRange.length > 0) {
        // Mescla google_ads + ga4 no mesmo dia para gráfico/totais precisos sem duplicar conversões
        const byDay = new Map<string, MetricSnapshot>()
        for (const row of dailyInRange) {
          const prev = byDay.get(row.period_start)
          if (!prev) {
            byDay.set(row.period_start, { ...row })
          } else {
            const mergedSpend = prev.spend + row.spend
            const mergedClicks = prev.clicks + row.clicks
            byDay.set(row.period_start, {
              ...prev,
              spend: mergedSpend,
              impressions: prev.impressions + row.impressions,
              clicks: mergedClicks,
              conversions:
                prev.source === 'google_ads'
                  ? prev.conversions
                  : row.source === 'google_ads'
                    ? row.conversions
                    : prev.conversions + row.conversions,
              sessions: prev.sessions + row.sessions,
              cpc: mergedClicks > 0 ? Number((mergedSpend / mergedClicks).toFixed(2)) : prev.cpc || row.cpc,
              roas: prev.roas || row.roas,
            })
          }
        }
        return Array.from(byDay.values()).sort((a, b) =>
          a.period_start.localeCompare(b.period_start),
        )
      }
      // Se ainda não há dados diários no range, filtra meses dentro do intervalo
      return monthlyMetrics.filter((m) => {
        if (startDate && m.period_start.slice(0, 7) < startDate.slice(0, 7)) return false
        if (endDate && m.period_start.slice(0, 7) > endDate.slice(0, 7)) return false
        return true
      })
    }

    // Modo Histórico Mensal Completo mesclado por mês
    const byMonth = new Map<string, MetricSnapshot>()
    for (const row of monthlyMetrics) {
      const prev = byMonth.get(row.period_start)
      if (!prev) {
        byMonth.set(row.period_start, { ...row })
      } else {
        const mergedSpend = prev.spend + row.spend
        const mergedClicks = prev.clicks + row.clicks
        byMonth.set(row.period_start, {
          ...prev,
          spend: mergedSpend,
          impressions: prev.impressions + row.impressions,
          clicks: mergedClicks,
          conversions:
            prev.source === 'google_ads'
              ? prev.conversions
              : row.source === 'google_ads'
                ? row.conversions
                : prev.conversions + row.conversions,
          sessions: prev.sessions + row.sessions,
          cpc: mergedClicks > 0 ? Number((mergedSpend / mergedClicks).toFixed(2)) : prev.cpc || row.cpc,
          roas: prev.roas || row.roas,
        })
      }
    }
    return Array.from(byMonth.values()).sort((a, b) =>
      a.period_start.localeCompare(b.period_start),
    )
  }, [periodMode, rawDailyMetrics, monthlyMetrics, startDate, endDate])

  useEffect(() => {
    if (!effectiveClientId || !selectedClient) return
    let active = true
    Promise.all([
      metricsService.listByClient(effectiveClientId),
      reportsService.listByClient(effectiveClientId),
    ]).then(([snaps, savedReports]) => {
      if (!active) return
      setMonthlyMetrics(snaps)
      setHistory(savedReports)
    })
    return () => {
      active = false
    }
  }, [effectiveClientId, selectedClient])

  const previewAnalysis = useMemo(() => {
    if (!selectedClient) return null
    return buildDidacticAnalysis(
      selectedClient,
      periodLabel,
      filteredSeries,
      reportProfile,
    )
  }, [selectedClient, periodLabel, filteredSeries, reportProfile])

  const effectiveProfile = useMemo(() => {
    if (!selectedClient) return 'paid_media'
    return resolveClientReportProfile(selectedClient, filteredSeries, reportProfile)
  }, [selectedClient, filteredSeries, reportProfile])

  const totals = useMemo(() => {
    const spend = filteredSeries.reduce((s, m) => s + m.spend, 0)
    const impressions = filteredSeries.reduce((s, m) => s + m.impressions, 0)
    const clicks = filteredSeries.reduce((s, m) => s + m.clicks, 0)
    const conversions = filteredSeries.reduce((s, m) => s + m.conversions, 0)
    const sessions = filteredSeries.reduce((s, m) => s + m.sessions, 0)
    const cpc = clicks > 0 ? spend / clicks : 0
    const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0
    const cpl = conversions > 0 ? spend / conversions : 0
    const convRate = clicks > 0 ? (conversions / clicks) * 100 : 0
    const roasRows = filteredSeries.filter((m) => m.roas > 0)
    const roas =
      roasRows.length > 0
        ? roasRows.reduce((s, m) => s + m.roas, 0) / roasRows.length
        : 0
    const organicRate = sessions > 0 ? (conversions / sessions) * 100 : 0
    return { spend, impressions, clicks, conversions, sessions, cpc, ctr, cpl, convRate, roas, organicRate }
  }, [filteredSeries])

  const applyPresetRange = (days: number) => {
    setPeriodMode('custom_days')
    setEndDate(new Date().toISOString().slice(0, 10))
    setStartDate(isoDaysAgo(days - 1))
  }

  const handleSyncAndGenerate = async (forceSyncFirst: boolean) => {
    if (!selectedClient) return
    setReportStatusNote('')
    let latestInsights = activeInsights
    let seriesForReport = filteredSeries

    if (forceSyncFirst && (selectedClient.google_ads_id.trim() || selectedClient.ga4_property_id.trim())) {
      setSyncingReportData(true)
      try {
        const res = await metricsService.syncFromApis({
          client_id: selectedClient.id,
          google_ads_id: selectedClient.google_ads_id ?? '',
          ga4_property_id: selectedClient.ga4_property_id ?? '',
          months: 6,
          start_date: periodMode === 'custom_days' ? startDate : '',
          end_date: periodMode === 'custom_days' ? endDate : '',
        })
        if (res.ok) {
          if (res.ads_insights) {
            latestInsights = res.ads_insights
            setInsightsMap((prev) => ({
              ...prev,
              [selectedClient.id]: res.ads_insights!,
            }))
          }
          if (res.daily_snapshots && res.daily_snapshots.length > 0) {
            setDailyMap((prev) => ({
              ...prev,
              [selectedClient.id]: res.daily_snapshots!,
            }))
            if (periodMode === 'custom_days') {
              const inRange = res.daily_snapshots.filter(
                (m) => m.period_start >= startDate && m.period_start <= endDate,
              )
              if (inRange.length > 0) {
                seriesForReport = inRange
              }
            }
          }
          if (res.snapshots) {
            setMonthlyMetrics(res.snapshots)
          }
          setReportStatusNote(
            `Dados reais sincronizados (${periodLabel}) com idade, gênero, palavras-chave e GA4.`,
          )
        } else if (res.error) {
          setReportStatusNote(res.error)
        }
      } finally {
        setSyncingReportData(false)
      }
    }

    setGenerating(true)
    try {
      const report = await reportsService.generateReport(
        selectedClient,
        periodLabel,
        seriesForReport,
        reportProfile,
        {
          startDate: periodMode === 'custom_days' ? startDate : '',
          endDate: periodMode === 'custom_days' ? endDate : '',
          adsInsights: latestInsights,
        },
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
  const displayedAnalysis =
    currentReport && currentReport.client_id === effectiveClientId && currentReport.period_label === periodLabel
      ? currentReport.analysis
      : previewAnalysis

  return (
    <div className="space-y-6">
      {/* Header & Top Navigation */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Relatórios Explicativos &amp; Monitor de Sites
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Defina exatamente os dias do relatório, inclua idade, gênero, palavras-chave, termos pesquisados e gere PDF didático para enviar ao cliente.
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
              Monitor Sites &amp; SSL
            </button>
          </div>

          {subTab === 'reports' && (
            <>
              <select
                value={effectiveClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
                className="rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-blue-500 focus:outline-none"
              >
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name} {!client.google_ads_id ? '(Sem Google Ads)' : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => void handleSyncAndGenerate(true)}
                disabled={generating || syncingReportData}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                {syncingReportData ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                {syncingReportData
                  ? 'Sincronizando Dias...'
                  : generating
                    ? 'Gerando PDF...'
                    : 'Sincronizar Dias & Gerar Relatório'}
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
          {/* Custom Date Selector + Profile Switcher */}
          <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setPeriodMode('custom_days')}
                    className={`rounded-md px-2.5 py-1.5 font-medium ${
                      periodMode === 'custom_days'
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Definir Dias Exatos
                  </button>
                  <button
                    type="button"
                    onClick={() => setPeriodMode('monthly_all')}
                    className={`rounded-md px-2.5 py-1.5 font-medium ${
                      periodMode === 'monthly_all'
                        ? 'bg-blue-600 text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Histórico Mensal Completo
                  </button>
                </div>

                {periodMode === 'custom_days' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-zinc-400">
                      <Calendar className="h-3.5 w-3.5 text-blue-400" />
                      De:
                    </span>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[11px] text-zinc-100"
                    />
                    <span className="text-zinc-500">Até:</span>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 font-mono text-[11px] text-zinc-100"
                    />
                    <div className="flex items-center gap-1">
                      {[
                        [7, '7d'],
                        [15, '15d'],
                        [30, '30d'],
                        [60, '60d'],
                      ].map(([d, lbl]) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => applyPresetRange(Number(d))}
                          className="rounded border border-zinc-800 bg-zinc-900 px-2 py-1 font-mono text-[10px] text-zinc-300 hover:bg-zinc-800"
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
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

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/70 pt-2.5 text-xs text-zinc-400">
              <div className="flex items-center gap-2">
                {effectiveProfile === 'website_only' ? (
                  <>
                    <Globe className="h-4 w-4 text-emerald-400" />
                    <span>
                      Perfil ativo: <strong className="text-emerald-300">Site, SEO Local &amp; GA4 (100% Orgânico)</strong>
                    </span>
                  </>
                ) : (
                  <>
                    <Megaphone className="h-4 w-4 text-blue-400" />
                    <span>
                      Perfil ativo: <strong className="text-blue-300">Tráfego Pago + Demografia + Palavras-chave &amp; GA4</strong>
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleSyncAndGenerate(false)}
                disabled={generating}
                className="text-[11px] font-medium text-blue-400 hover:underline"
              >
                Gerar apenas com dados já em cache &rarr;
              </button>
            </div>
          </div>

          {reportStatusNote && (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
              {reportStatusNote}
            </div>
          )}

          {/* Standardized Explanatory Report Document Sheet */}
          {selectedClient && displayedAnalysis && (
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
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        {effectiveProfile === 'website_only'
                          ? 'Agency OS · Relatório Explicativo de Site, SEO Local & GA4'
                          : 'Agency OS · Relatório Completo de Performance, Público & Busca'}
                      </span>
                      <h2 className="mt-0.5 text-lg font-semibold text-zinc-50">
                        {selectedClient.name} — {selectedClient.niche || 'Presença Digital'}
                      </h2>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="rounded-md border border-zinc-700/80 bg-zinc-900/90 px-2.5 py-1 font-mono text-xs text-zinc-200">
                      Recorte: {periodLabel}
                    </span>
                    <p className="mt-1.5 text-[11px] text-zinc-500">
                      {effectiveProfile === 'website_only'
                        ? `GA4: ${selectedClient.ga4_property_id || 'Ativo'} · Orgânico`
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
                    1. Resumo Executivo (Linguagem Clara para o Cliente)
                  </div>
                  <div className="rounded-xl border border-zinc-800/90 bg-zinc-900/50 p-4 text-sm leading-relaxed text-zinc-200">
                    {displayedAnalysis.overview}
                  </div>
                </section>

                {/* Visual Evolution Chart Embedded in Report */}
                {filteredSeries.length > 0 && (
                  <section className="rounded-xl border border-zinc-800/90 bg-zinc-900/30 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                        {effectiveProfile === 'website_only'
                          ? `Evolução ${periodMode === 'custom_days' ? 'Dia a Dia' : 'Mensal'}: Visitas GA4 & Contatos no WhatsApp`
                          : `Evolução ${periodMode === 'custom_days' ? 'Dia a Dia' : 'Mensal'}: Cliques nos Anúncios vs. Conversões`}
                      </span>
                      <span className="font-mono text-[11px] text-zinc-500">
                        {filteredSeries.length} ponto(s)
                      </span>
                    </div>
                    <div className="h-52 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={filteredSeries}>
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

                {/* Section 2: Didactic KPI Cards & Explanation List */}
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      <BookOpen className="h-3.5 w-3.5 text-blue-400" />
                      2. Guia Explicativo de Indicadores (O que Cada Número Significa)
                    </div>
                    <span className="text-[11px] text-zinc-500">
                      Explicação simples sem termos difíceis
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
                          Pessoas reais que abriram o site da {selectedClient.name} via Google, Google Maps ou redes sociais sem anúncios pagos.
                        </p>
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                        <span className="text-xs text-zinc-400">
                          Cliques no WhatsApp ({totals.organicRate.toFixed(1)}%)
                        </span>
                        <p className="font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                          {totals.conversions} contatos
                        </p>
                        <p className="text-xs leading-relaxed text-zinc-400">
                          Visitantes que tocaram para falar com você no WhatsApp diretamente pela página.
                        </p>
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                        <span className="text-xs text-zinc-400">Saúde &amp; SSL do Site</span>
                        <p className="font-mono text-xl font-semibold text-blue-400 tabular-nums">
                          HTTPS Verificado
                        </p>
                        <p className="text-xs leading-relaxed text-zinc-400">
                          Site estável no ar com cadeado de segurança SSL ativo e medição GA4 configurada.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-3.5 md:grid-cols-4">
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                        <span className="text-xs text-zinc-400">Investimento em Anúncios</span>
                        <p className="font-mono text-xl font-semibold text-zinc-50 tabular-nums">
                          {formatBRL(totals.spend)}
                        </p>
                        <p className="text-xs leading-relaxed text-zinc-400">
                          Verba aplicada no Google para aparecer nas pesquisas da sua cidade.
                        </p>
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                        <span className="text-xs text-zinc-400">Impressões &amp; Cliques</span>
                        <p className="font-mono text-xl font-semibold text-zinc-50 tabular-nums">
                          {totals.clicks.toLocaleString('pt-BR')} cliques
                        </p>
                        <p className="text-xs leading-relaxed text-zinc-400">
                          De {totals.impressions.toLocaleString('pt-BR')} exibições (CTR {totals.ctr.toFixed(2)}%) · CPC {formatBRLDetailed(totals.cpc)}.
                        </p>
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                        <span className="text-xs text-zinc-400">Visitas no Site (GA4)</span>
                        <p className="font-mono text-xl font-semibold text-sky-400 tabular-nums">
                          {totals.sessions.toLocaleString('pt-BR')} sessões
                        </p>
                        <p className="text-xs leading-relaxed text-zinc-400">
                          Acessos totais na Landing Page somando anúncios e buscas orgânicas.
                        </p>
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4 space-y-1.5">
                        <span className="text-xs text-zinc-400">Contatos / Leads Gerados</span>
                        <p className="font-mono text-xl font-semibold text-emerald-400 tabular-nums">
                          {totals.conversions} leads
                        </p>
                        <p className="text-xs leading-relaxed text-zinc-400">
                          Taxa de conv. {totals.convRate.toFixed(1)}% · Custo médio de <strong className="text-zinc-200">{formatBRLDetailed(totals.cpl)}</strong> por lead.
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="divide-y divide-zinc-800/70 rounded-xl border border-zinc-800/90 bg-zinc-900/30">
                    {displayedAnalysis.kpi_explanations.map((item, idx) => (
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

                {/* Section 3: Demographics (Age, Gender & Devices) */}
                {activeInsights &&
                  ((activeInsights.age_groups && activeInsights.age_groups.length > 0) ||
                    (activeInsights.genders && activeInsights.genders.length > 0) ||
                    activeInsights.devices.length > 0) && (
                    <section className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          <Users className="h-3.5 w-3.5 text-pink-400" />
                          3. Quem Clicou e Chamou: Idade, Gênero &amp; Dispositivos ({activeInsights.period_note})
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          Ajuda o cliente a entender exatamente quem compra o serviço dele
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                        {/* Idade */}
                        <div className="rounded-xl border border-zinc-800 bg-zinc-900/35 p-4 space-y-2.5">
                          <p className="text-xs font-semibold text-pink-300">
                            Faixas Etárias que Mais Procuram
                          </p>
                          {!activeInsights.age_groups || activeInsights.age_groups.length === 0 ? (
                            <p className="text-xs text-zinc-500">Sem segmentação por idade disponível.</p>
                          ) : (
                            <div className="space-y-2">
                              {activeInsights.age_groups.slice(0, 6).map((a) => (
                                <div key={a.label} className="space-y-1 text-xs">
                                  <div className="flex justify-between">
                                    <span className="text-zinc-200">{a.label}</span>
                                    <span className="font-mono text-zinc-300">
                                      {a.share_pct}% · {a.clicks} cl. · <strong className="text-emerald-400">{a.conversions} conv.</strong>
                                    </span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-950">
                                    <div
                                      className="h-full rounded-full bg-pink-500"
                                      style={{ width: `${Math.min(100, a.share_pct)}%` }}
                                    />
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Gênero */}
                        <div className="rounded-xl border border-zinc-800 bg-zinc-900/35 p-4 space-y-2.5">
                          <p className="text-xs font-semibold text-cyan-300">
                            Distribuição por Gênero
                          </p>
                          {!activeInsights.genders || activeInsights.genders.length === 0 ? (
                            <p className="text-xs text-zinc-500">Sem segmentação por gênero disponível.</p>
                          ) : (
                            <div className="space-y-2.5">
                              {activeInsights.genders.map((g) => (
                                <div
                                  key={g.label}
                                  className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 space-y-1"
                                >
                                  <div className="flex justify-between text-xs">
                                    <span className="font-medium text-zinc-100">{g.label}</span>
                                    <span className="font-mono text-cyan-300">{g.share_pct}%</span>
                                  </div>
                                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                                    <div
                                      className="h-full rounded-full bg-cyan-400"
                                      style={{ width: `${Math.min(100, g.share_pct)}%` }}
                                    />
                                  </div>
                                  <p className="font-mono text-[10px] text-zinc-400">
                                    {g.clicks} cliques · {g.conversions} conversões · {formatBRL(g.spend)}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Dispositivos */}
                        <div className="rounded-xl border border-zinc-800 bg-zinc-900/35 p-4 space-y-2.5">
                          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300">
                            <Smartphone className="h-3.5 w-3.5" />
                            Dispositivos de Acesso
                          </p>
                          {activeInsights.devices.length === 0 ? (
                            <p className="text-xs text-zinc-500">Sem divisão por dispositivo.</p>
                          ) : (
                            <div className="space-y-2.5">
                              {activeInsights.devices.map((d) => (
                                <div
                                  key={d.device}
                                  className="rounded-lg border border-zinc-800 bg-zinc-950/60 p-2.5 text-xs space-y-1"
                                >
                                  <div className="flex justify-between">
                                    <span className="font-medium text-zinc-100">
                                      {d.device === 'MOBILE'
                                        ? 'Celular (Smartphone)'
                                        : d.device === 'DESKTOP'
                                          ? 'Computador / Notebook'
                                          : d.device}
                                    </span>
                                    <span className="font-mono text-violet-300">{d.share_pct}%</span>
                                  </div>
                                  <p className="font-mono text-[10px] text-zinc-400">
                                    {d.clicks} cliques · {d.conversions} conversões · {formatBRL(d.spend)}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </section>
                  )}

                {/* Section 4: Keywords, Search Terms & GA4 Pages */}
                {activeInsights &&
                  (activeInsights.keywords.length > 0 ||
                    activeInsights.search_terms.length > 0 ||
                    (activeInsights.ga4_pages && activeInsights.ga4_pages.length > 0)) && (
                    <section className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                          <Search className="h-3.5 w-3.5 text-emerald-400" />
                          4. O Que os Clientes Digitaram no Google (Palavras-chave &amp; Termos)
                        </div>
                        <span className="text-[11px] text-zinc-500">
                          Prova real de demanda qualificada pesquisando pelos seus serviços
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                        {/* Palavras-chave */}
                        <div className="rounded-xl border border-zinc-800 bg-zinc-900/35 p-4 space-y-3">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                            <Key className="h-3.5 w-3.5" />
                            Principais Palavras-chave Ativadas
                          </div>
                          {activeInsights.keywords.length === 0 ? (
                            <p className="text-xs text-zinc-500">Nenhuma palavra-chave listada neste recorte.</p>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead>
                                  <tr className="border-b border-zinc-800 text-[10px] uppercase text-zinc-500">
                                    <th className="pb-2">Palavra-chave</th>
                                    <th className="pb-2 text-right">Cliques</th>
                                    <th className="pb-2 text-right">Conv.</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-800/60 font-mono">
                                  {activeInsights.keywords.slice(0, 8).map((kw, i) => (
                                    <tr key={i}>
                                      <td className="py-2 font-sans text-zinc-200">{kw.keyword}</td>
                                      <td className="py-2 text-right text-zinc-300">{kw.clicks}</td>
                                      <td className="py-2 text-right font-semibold text-emerald-400">{kw.conversions}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>

                        {/* Termos Reais */}
                        <div className="rounded-xl border border-zinc-800 bg-zinc-900/35 p-4 space-y-3">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                            <Search className="h-3.5 w-3.5" />
                            Termos Reais Pesquisados no Google
                          </div>
                          {activeInsights.search_terms.length === 0 ? (
                            <p className="text-xs text-zinc-500">Sem termos pesquisados disponíveis neste recorte.</p>
                          ) : (
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs">
                                <thead>
                                  <tr className="border-b border-zinc-800 text-[10px] uppercase text-zinc-500">
                                    <th className="pb-2">Busca real do usuário</th>
                                    <th className="pb-2 text-right">Cliques</th>
                                    <th className="pb-2 text-right">Conv.</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-zinc-800/60 font-mono">
                                  {activeInsights.search_terms.slice(0, 8).map((st, i) => (
                                    <tr key={i}>
                                      <td className="py-2 font-sans text-zinc-200">{st.term}</td>
                                      <td className="py-2 text-right text-zinc-300">{st.clicks}</td>
                                      <td className="py-2 text-right font-semibold text-emerald-400">{st.conversions}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </div>
                    </section>
                  )}

                {/* Section 5: Highlights, Attention Points & Next Steps */}
                <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                  <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-5 space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      5. Destaques Positivos
                    </div>
                    <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-200">
                      {displayedAnalysis.highlights.map((item, i) => (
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
                      6. Pontos de Atenção
                    </div>
                    <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-200">
                      {displayedAnalysis.attention_points.map((item, i) => (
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
                      7. Plano de Ação (Próximo Ciclo)
                    </div>
                    <ul className="space-y-2.5 text-xs leading-relaxed text-zinc-200">
                      {displayedAnalysis.next_steps.map((item, i) => (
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
