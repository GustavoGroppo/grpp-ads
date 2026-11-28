import {
  AlertTriangle,
  Check,
  Copy,
  Globe,
  Key,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Sparkles,
  TrendingUp,
  UploadCloud,
  Users,
} from 'lucide-react'
import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatBRL, formatBRLDetailed } from '../../lib/formatters'
import { metricsService } from '../../services/metricsService'
import type {
  Client,
  GoogleAdsInsights,
  MetricSnapshot,
  MetricSource,
} from '../../types/agency'
import { localIsoDaysAgo, toLocalIsoDate } from '../../lib/dateUtils'
import { DateRangePicker } from '../ui/DateRangePicker'

interface PerformanceModuleProps {
  clients: Client[]
}

export function PerformanceModule({ clients }: PerformanceModuleProps) {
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
  const [sourceFilter, setSourceFilter] = useState<'all' | 'google_ads' | 'ga4'>('all')
  const [granularity, setGranularity] = useState<'monthly' | 'daily'>('monthly')
  const [filterByDates, setFilterByDates] = useState(false)
  const [startDate, setStartDate] = useState<string>(() => localIsoDaysAgo(29))
  const [endDate, setEndDate] = useState<string>(() => toLocalIsoDate(new Date()))
  const [snapshots, setSnapshots] = useState<MetricSnapshot[]>([])
  const [dailyMap, setDailyMap] = useState<Record<string, MetricSnapshot[]>>({})
  const [showAddForm, setShowAddForm] = useState(false)
  const [periodStart, setPeriodStart] = useState(
    () => `${toLocalIsoDate(new Date()).slice(0, 7)}-01`,
  )
  const [source, setSource] = useState<MetricSource>('google_ads')
  const [spend, setSpend] = useState(0)
  const [clicks, setClicks] = useState(0)
  const [conversions, setConversions] = useState(0)
  const [sessions, setSessions] = useState(0)
  const roas = 0
  const [feedback, setFeedback] = useState('')
  const [syncingApis, setSyncingApis] = useState(false)
  const [syncError, setSyncError] = useState('')
  const [insightsMap, setInsightsMap] = useState<Record<string, GoogleAdsInsights>>({})
  const [insightTab, setInsightTab] = useState<
    'campaigns' | 'terms' | 'keywords' | 'age' | 'gender' | 'devices' | 'ga4'
  >('campaigns')
  const [copiedNegatives, setCopiedNegatives] = useState(false)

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

  const rawDailySnapshots = useMemo(
    () =>
      dailyMap[effectiveClientId] ??
      (effectiveClientId ? metricsService.getCachedDailyMetrics(effectiveClientId) : []),
    [dailyMap, effectiveClientId],
  )

  const availableDailyDates = useMemo(
    () => new Set(rawDailySnapshots.map((d) => d.period_start)),
    [rawDailySnapshots],
  )

  useEffect(() => {
    if (!effectiveClientId) return
    let active = true
    metricsService
      .listByClient(effectiveClientId)
      .then((rows) => {
        if (active) setSnapshots(rows)
      })
      .catch((err) => {
        if (active) {
          setSyncError(
            err instanceof Error ? err.message : 'Erro ao carregar métricas do cliente.',
          )
        }
      })
    return () => {
      active = false
    }
  }, [effectiveClientId])

  const filteredSnapshots = useMemo(() => {
    const base = granularity === 'daily' ? rawDailySnapshots : snapshots
    return base.filter((s) => {
      if (sourceFilter !== 'all' && s.source !== sourceFilter) return false
      if (filterByDates) {
        if (granularity === 'daily') {
          if (startDate && s.period_start < startDate) return false
          if (endDate && s.period_start > endDate) return false
        } else {
          if (startDate && s.period_start.slice(0, 7) < startDate.slice(0, 7)) return false
          if (endDate && s.period_start.slice(0, 7) > endDate.slice(0, 7)) return false
        }
      }
      return true
    })
  }, [granularity, rawDailySnapshots, snapshots, sourceFilter, filterByDates, startDate, endDate])

  const chartSeries = useMemo(() => {
    if (sourceFilter !== 'all') return filteredSnapshots
    const byKey = new Map<string, MetricSnapshot>()
    for (const s of filteredSnapshots) {
      const existing = byKey.get(s.period_start)
      if (!existing) {
        byKey.set(s.period_start, { ...s })
      } else {
        const mergedSpend = existing.spend + s.spend
        const mergedClicks = existing.clicks + s.clicks
        byKey.set(s.period_start, {
          ...existing,
          spend: mergedSpend,
          impressions: existing.impressions + s.impressions,
          clicks: mergedClicks,
          conversions:
            existing.source === 'google_ads'
              ? existing.conversions
              : s.source === 'google_ads'
                ? s.conversions
                : existing.conversions + s.conversions,
          sessions: existing.sessions + s.sessions,
          cpc: mergedClicks > 0 ? Number((mergedSpend / mergedClicks).toFixed(2)) : existing.cpc || s.cpc,
          roas: existing.roas || s.roas,
        })
      }
    }
    return Array.from(byKey.values()).sort((a, b) =>
      a.period_start.localeCompare(b.period_start),
    )
  }, [filteredSnapshots, sourceFilter])

  const totals = useMemo(() => {
    const totalSpend = chartSeries.reduce((sum, s) => sum + s.spend, 0)
    const totalImpressions = chartSeries.reduce((sum, s) => sum + s.impressions, 0)
    const totalClicks = chartSeries.reduce((sum, s) => sum + s.clicks, 0)
    const totalConversions = chartSeries.reduce((sum, s) => sum + s.conversions, 0)
    const totalSessions = chartSeries.reduce((sum, s) => sum + s.sessions, 0)
    const avgCpc = totalClicks > 0 ? totalSpend / totalClicks : 0
    const avgCtr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0
    const convRate = totalClicks > 0 ? (totalConversions / totalClicks) * 100 : 0
    const sessionConvRate = totalSessions > 0 ? (totalConversions / totalSessions) * 100 : 0
    const connectRate = totalClicks > 0 && totalSessions > 0 ? (totalSessions / totalClicks) * 100 : 0
    const avgCpl = totalConversions > 0 ? totalSpend / totalConversions : 0
    const roasRows = chartSeries.filter((s) => s.roas > 0)
    const avgRoas =
      roasRows.length > 0
        ? roasRows.reduce((sum, s) => sum + s.roas, 0) / roasRows.length
        : 0

    const last = chartSeries[chartSeries.length - 1]
    const prev = chartSeries[chartSeries.length - 2]
    const convDeltaPct =
      last && prev && prev.conversions > 0
        ? ((last.conversions - prev.conversions) / prev.conversions) * 100
        : 0
    const cpcDeltaPct =
      last && prev && prev.cpc > 0
        ? ((last.cpc - prev.cpc) / prev.cpc) * 100
        : 0

    return {
      totalSpend,
      totalImpressions,
      totalClicks,
      totalConversions,
      totalSessions,
      avgCpc,
      avgCtr,
      convRate,
      sessionConvRate,
      connectRate,
      avgCpl,
      avgRoas,
      convDeltaPct,
      cpcDeltaPct,
    }
  }, [chartSeries])

  const wastedTerms = useMemo(() => {
    if (!activeInsights?.search_terms) return []
    return activeInsights.search_terms.filter((t) => t.spend > 0 && t.conversions === 0)
  }, [activeInsights])

  const soloDiagnostics = useMemo(() => {
    const items: Array<{ severity: 'alta' | 'media' | 'ok'; title: string; action: string }> = []
    if (wastedTerms.length > 0) {
      const wastedSpend = wastedTerms.reduce((s, t) => s + t.spend, 0)
      items.push({
        severity: wastedSpend >= 50 ? 'alta' : 'media',
        title: `${wastedTerms.length} termo(s) pesquisado(s) sem conversão (${formatBRLDetailed(wastedSpend)} gastos)`,
        action: `Negativar termos como "${wastedTerms.slice(0, 3).map((t) => t.term).join('", "')}" para estancar desperdício imediatamente.`,
      })
    }
    if (activeInsights?.age_groups && activeInsights.age_groups.length > 0) {
      const withConv = activeInsights.age_groups.filter((a) => a.conversions > 0)
      const bestAge = [...withConv].sort((a, b) => a.cpl - b.cpl)[0]
      if (bestAge) {
        items.push({
          severity: 'ok',
          title: `Faixa etária campeã: ${bestAge.label}`,
          action: `${bestAge.conversions} conversão(ões) com CPL de ${formatBRLDetailed(bestAge.cpl)} (${bestAge.share_pct}% dos cliques). Considere lance +15% nesta faixa.`,
        })
      }
    }
    if (totals.totalClicks > 20 && totals.convRate < 3.0) {
      items.push({
        severity: 'alta',
        title: `Taxa de conversão da Landing Page em ${totals.convRate.toFixed(1)}% (abaixo de 3%)`,
        action: 'Reforce botão flutuante do WhatsApp na 1ª dobra, velocidade no celular e alinhamento entre palavra-chave e headline.',
      })
    } else if (totals.totalConversions > 0) {
      items.push({
        severity: 'ok',
        title: `Eficiência saudável: ${totals.totalConversions} conversões (${totals.convRate.toFixed(1)}% de taxa)`,
        action: 'Mantenha o foco nos grupos exatos com maior conversão e acompanhe diariamente no filtro Dia a Dia.',
      })
    }
    if (activeInsights?.devices && activeInsights.devices.length > 0) {
      const mobile = activeInsights.devices.find((d) => d.device === 'MOBILE')
      if (mobile && mobile.share_pct >= 65) {
        items.push({
          severity: 'media',
          title: `${mobile.share_pct}% dos cliques vêm de Celular (Mobile)`,
          action: 'Priorize velocidade < 2s no 4G e abertura instantânea do WhatsApp no toque.',
        })
      }
    }
    return items
  }, [activeInsights, wastedTerms, totals])

  const handleAddSnapshot = async (e: FormEvent) => {
    e.preventDefault()
    if (!effectiveClientId) return
    const cpc = clicks > 0 ? Number((spend / clicks).toFixed(2)) : 0
    const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
    const parts = periodStart.split('-')
    const label =
      parts.length >= 2
        ? `${months[Math.max(0, Math.min(11, Number(parts[1]) - 1))]}/${parts[0].slice(-2)}`
        : periodStart

    await metricsService.create({
      client_id: effectiveClientId,
      period_start: periodStart,
      period_end: periodStart,
      period_label: label,
      source,
      spend: Number(spend),
      impressions: Number(clicks) * 19,
      clicks: Number(clicks),
      conversions: Number(conversions),
      cpc,
      roas: Number(roas),
      sessions: Number(sessions),
    })
    const updated = await metricsService.listByClient(effectiveClientId)
    setSnapshots(updated)
    setShowAddForm(false)
    setFeedback('Período registrado nos gráficos do cliente.')
    setTimeout(() => setFeedback(''), 3000)
  }

  const handleCsvUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !effectiveClientId) return
    const text = await file.text()
    try {
      const imported = await metricsService.importCsv(effectiveClientId, text)
      const updated = await metricsService.listByClient(effectiveClientId)
      setSnapshots(updated)
      setFeedback(`${imported.length} período(s) importado(s) do CSV com sucesso.`)
      setTimeout(() => setFeedback(''), 3500)
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erro ao importar CSV.')
    }
  }

  const handleSyncApis = async (
    useCustomDates = false,
    overrideRange?: { startDate: string; endDate: string },
  ) => {
    if (!selectedClient) return
    const syncStart = overrideRange?.startDate ?? startDate
    const syncEnd = overrideRange?.endDate ?? endDate
    const applyDates = Boolean(overrideRange) || useCustomDates || filterByDates
    setSyncingApis(true)
    setSyncError('')
    setFeedback('')
    try {
      const res = await metricsService.syncFromApis({
        client_id: selectedClient.id,
        google_ads_id: selectedClient.google_ads_id ?? '',
        ga4_property_id: selectedClient.ga4_property_id ?? '',
        months: 6,
        start_date: applyDates ? syncStart : '',
        end_date: applyDates ? syncEnd : '',
      })
      if (!res.ok) {
        setSyncError(res.error || 'Não foi possível sincronizar.')
        return
      }
      if (res.ads_insights) {
        const syncedInsights = res.ads_insights
        setInsightsMap((prev) => ({
          ...prev,
          [selectedClient.id]: syncedInsights,
        }))
      }
      if (res.daily_snapshots && res.daily_snapshots.length > 0) {
        const dailyRows = res.daily_snapshots
        setDailyMap((prev) => ({
          ...prev,
          [selectedClient.id]: dailyRows,
        }))
      }
      if (res.snapshots && res.snapshots.length > 0) {
        setSnapshots(res.snapshots)
      } else {
        const updated = await metricsService.listByClient(selectedClient.id)
        setSnapshots(updated)
      }
      const origins = [
        res.google_ads_synced ? 'Google Ads' : null,
        res.ga4_synced ? 'GA4' : null,
      ]
        .filter(Boolean)
        .join(' + ')
      const warnSuffix = res.warnings.length ? ` (${res.warnings.join(' | ')})` : ''
      if (res.imported_count === 0 && !(res.snapshots && res.snapshots.length > 0)) {
        setSyncError(
          `Conectado em ${origins || 'API'}, mas nenhum dado foi retornado no período. Confira os IDs na ficha do cliente.${warnSuffix}`,
        )
        return
      }
      const dailyCount = res.daily_snapshots?.length ?? 0
      setFeedback(
        `Sincronizado via ${origins}: ${res.imported_count || res.snapshots?.length || 0} mês(es) + ${dailyCount} registro(s) diário(s) + demografia/termos carregados.${warnSuffix}`,
      )
      setTimeout(() => setFeedback(''), 6000)
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Erro ao sincronizar Google Ads / GA4.',
      )
    } finally {
      setSyncingApis(false)
    }
  }

  const handleCopyNegatives = async () => {
    if (wastedTerms.length === 0) return
    const text = wastedTerms.map((t) => `[${t.term}]`).join('\n')
    await navigator.clipboard.writeText(text)
    setCopiedNegatives(true)
    setTimeout(() => setCopiedNegatives(false), 2000)
  }

  const brandColor = selectedClient?.brand_colors.primary || '#3b82f6'

  if (clients.length === 0) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Performance &amp; Gráficos 360°
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Evolução mensal e dia a dia de Investimento, Cliques, Conversões, CPC, ROAS, Demografia e GA4.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-6 py-12 text-center">
          <p className="text-sm font-medium text-zinc-200">
            Nenhum cliente cadastrado ainda
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            Cadastre seu primeiro cliente na aba Dashboard &amp; Clientes para sincronizar Google Ads e GA4.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header & Client Selector */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-50">
            Performance &amp; Gráficos 360° (Mensal · Dia a Dia · Demografia)
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Acompanhamento completo de Google Ads + GA4 por mês, por dia, idade, gênero, palavras-chave e páginas do site.
          </p>
          {selectedClient && (
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
              <span className="rounded border border-zinc-800 bg-zinc-900/70 px-2 py-0.5">
                Ads ID: {selectedClient.google_ads_id || 'não informado'}
              </span>
              <span className="rounded border border-zinc-800 bg-zinc-900/70 px-2 py-0.5">
                GA4 ID: {selectedClient.ga4_property_id || 'não informado'}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={effectiveClientId}
            onChange={(e) => setSelectedClientId(e.target.value)}
            className="rounded-lg border border-zinc-800 bg-[#111114] px-3.5 py-2 text-xs font-medium text-zinc-100 focus:border-blue-500 focus:outline-none"
          >
            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.name} ({client.niche || 'Geral'})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleSyncApis(filterByDates)}
            disabled={syncingApis}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-50"
            title="Puxar dados mensais, dia a dia, idade, gênero, termos e GA4"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncingApis ? 'animate-spin' : ''}`} />
            {syncingApis ? 'Sincronizando...' : 'Sincronizar Tudo (Ads + GA4)'}
          </button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-800 bg-[#111114] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900">
            <UploadCloud className="h-3.5 w-3.5 text-blue-400" />
            Importar CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleCsvUpload}
            />
          </label>

          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-500"
          >
            <Plus className="h-3.5 w-3.5" />
            Lançar Mês
          </button>
        </div>
      </div>

      {/* Filter & Granularity Bar */}
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-800/90 bg-[#111114] p-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Granularidade: Mensal vs Dia a Dia */}
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setGranularity('monthly')}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                granularity === 'monthly'
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Visão Mensal
            </button>
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                granularity === 'daily'
                  ? 'bg-blue-600 text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Dia a Dia (Diário)
            </button>
          </div>

          {/* Filtro Fonte */}
          <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'google_ads', label: 'Só Google Ads' },
                { id: 'ga4', label: 'Só GA4' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                  sourceFilter === opt.id
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Visual Interactive Date Range Picker */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <DateRangePicker
            startDate={startDate}
            endDate={endDate}
            allTime={!filterByDates}
            allowAllTime
            allTimeLabel={granularity === 'daily' ? 'Todos os dias em cache' : 'Todos os meses'}
            availableDates={availableDailyDates}
            align="right"
            syncing={syncingApis}
            syncLabel="Aplicar & Buscar API"
            onSyncRequested={(range) => {
              setStartDate(range.startDate)
              setEndDate(range.endDate)
              setFilterByDates(true)
              const sMs = new Date(`${range.startDate}T12:00:00`).getTime()
              const eMs = new Date(`${range.endDate}T12:00:00`).getTime()
              if (Math.round((eMs - sMs) / 86_400_000) <= 90) {
                setGranularity('daily')
              }
              void handleSyncApis(true, range)
            }}
            onChange={(next) => {
              setStartDate(next.startDate)
              setEndDate(next.endDate)
              setFilterByDates(!next.allTime)
              if (!next.allTime) {
                const sMs = new Date(`${next.startDate}T12:00:00`).getTime()
                const eMs = new Date(`${next.endDate}T12:00:00`).getTime()
                if (Math.round((eMs - sMs) / 86_400_000) <= 90) {
                  setGranularity('daily')
                }
              }
            }}
          />

          <button
            type="button"
            onClick={() => void handleSyncApis(filterByDates)}
            disabled={syncingApis}
            className="inline-flex items-center gap-1.5 rounded-xl border border-blue-500/35 bg-blue-600/15 px-3 py-1.5 font-medium text-blue-200 hover:bg-blue-600/25 disabled:opacity-40"
            title="Buscar dados exatos deste período na API Google Ads + GA4"
          >
            <RefreshCw className={`h-3 w-3 ${syncingApis ? 'animate-spin' : ''}`} />
            Buscar Período na API
          </button>
        </div>
      </div>

      {granularity === 'daily' &&
        (rawDailySnapshots.length === 0 || (filterByDates && filteredSnapshots.length === 0)) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
            <span>
              {rawDailySnapshots.length === 0
                ? 'Ainda não há histórico diário em cache para este cliente. Clique ao lado para buscar os dados dia a dia direto do Google Ads & GA4.'
                : 'Ainda não há registros diários em cache dentro das datas escolhidas. Clique ao lado para buscar exatamente esses dias na API.'}
            </span>
            <button
              type="button"
              onClick={() => void handleSyncApis(true)}
              disabled={syncingApis}
              className="rounded-md bg-blue-600 px-3 py-1.5 text-[11px] font-medium text-white hover:bg-blue-500"
            >
              Carregar Dados Dia a Dia Agora
            </button>
          </div>
        )}

      {feedback && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-300">
          {feedback}
        </div>
      )}

      {syncError && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          {syncError}
        </div>
      )}

      {/* Manual Month Entry Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddSnapshot}
          className="rounded-xl border border-zinc-800 bg-[#111114] p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Novo Snapshot Mensal — {selectedClient?.name}
            </h3>
            <span className="text-[11px] text-zinc-500">
              Formato CSV suportado: data,investimento,cliques,conversoes,sessoes
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Mês / Ano</label>
              <div className="grid grid-cols-[1fr_76px] gap-1.5">
                <select
                  value={periodStart.slice(5, 7) || '01'}
                  onChange={(e) => {
                    const y = periodStart.slice(0, 4) || '2026'
                    setPeriodStart(`${y}-${e.target.value}-01`)
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 text-xs text-zinc-100"
                >
                  {[
                    ['01', 'Jan'],
                    ['02', 'Fev'],
                    ['03', 'Mar'],
                    ['04', 'Abr'],
                    ['05', 'Mai'],
                    ['06', 'Jun'],
                    ['07', 'Jul'],
                    ['08', 'Ago'],
                    ['09', 'Set'],
                    ['10', 'Out'],
                    ['11', 'Nov'],
                    ['12', 'Dez'],
                  ].map(([mVal, mLbl]) => (
                    <option key={mVal} value={mVal}>
                      {mLbl}
                    </option>
                  ))}
                </select>
                <select
                  value={periodStart.slice(0, 4) || '2026'}
                  onChange={(e) => {
                    const m = periodStart.slice(5, 7) || '01'
                    setPeriodStart(`${e.target.value}-${m}-01`)
                  }}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2 py-1.5 font-mono text-xs text-zinc-100"
                >
                  {['2024', '2025', '2026', '2027'].map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Fonte</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as MetricSource)}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-100"
              >
                <option value="google_ads">Google Ads</option>
                <option value="meta_ads">Meta Ads</option>
                <option value="ga4">GA4</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Investimento (R$)</label>
              <input
                type="number"
                value={spend}
                onChange={(e) => setSpend(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Cliques</label>
              <input
                type="number"
                value={clicks}
                onChange={(e) => setClicks(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Conversões</label>
              <input
                type="number"
                value={conversions}
                onChange={(e) => setConversions(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-zinc-400">Sessões (GA4)</label>
              <input
                type="number"
                value={sessions}
                onChange={(e) => setSessions(Number(e.target.value))}
                className="w-full rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 font-mono text-xs text-zinc-100"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-lg border border-zinc-800 px-3 py-1.5 text-xs text-zinc-400"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-blue-500"
            >
              Salvar Snapshot
            </button>
          </div>
        </form>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] text-zinc-400">Investimento Acumulado</span>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {formatBRL(totals.totalSpend)}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
            CPL médio: {formatBRLDetailed(totals.avgCpl)}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] text-zinc-400">Impressões (Ads)</span>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {totals.totalImpressions.toLocaleString('pt-BR')}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
            CTR médio: {totals.avgCtr.toFixed(2)}%
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] text-zinc-400">Cliques Totais</span>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {totals.totalClicks.toLocaleString('pt-BR')}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
            Taxa conv.: {totals.convRate.toFixed(1)}%
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">Conversões (Leads)</span>
            {totals.convDeltaPct !== 0 && (
              <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                <TrendingUp className="h-2.5 w-2.5" />
                {totals.convDeltaPct > 0 ? '+' : ''}
                {totals.convDeltaPct.toFixed(0)}%
              </span>
            )}
          </div>
          <p className="mt-1.5 font-mono text-lg font-semibold text-emerald-400 tabular-nums">
            {totals.totalConversions.toLocaleString('pt-BR')}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
            {totals.avgCpl > 0 ? `${formatBRLDetailed(totals.avgCpl)} / conv.` : 'Sem custo/conv.'}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-zinc-400">CPC Médio</span>
            {totals.cpcDeltaPct !== 0 && (
              <span className="rounded bg-blue-500/10 px-1.5 py-0.5 font-mono text-[10px] text-blue-300">
                {totals.cpcDeltaPct > 0 ? '+' : ''}
                {totals.cpcDeltaPct.toFixed(0)}%
              </span>
            )}
          </div>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {formatBRLDetailed(totals.avgCpc)}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-blue-400">
            ROAS: {totals.avgRoas.toFixed(2)}x
          </p>
        </div>
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-4">
          <span className="text-[11px] text-zinc-400">Sessões no Site (GA4)</span>
          <p className="mt-1.5 font-mono text-lg font-semibold text-zinc-50 tabular-nums">
            {totals.totalSessions.toLocaleString('pt-BR')}
          </p>
          <p className="mt-0.5 font-mono text-[10px] text-zinc-500">
            Conv. s/ sessões: {totals.sessionConvRate.toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Funil Visual de Conversão + Diagnóstico Solo-Founder */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 lg:col-span-7 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              Funil Visual de Aquisição ({granularity === 'daily' ? 'Dia a Dia' : 'Mensal'})
            </h3>
            {totals.connectRate > 0 && (
              <span className="rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[10px] text-blue-300">
                Connect Rate: {totals.connectRate.toFixed(0)}% cliques &rarr; sessões
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: '1. Impressões',
                val: totals.totalImpressions.toLocaleString('pt-BR'),
                sub: 'Alcance Ads',
                width: '100%',
                color: 'bg-zinc-600',
              },
              {
                label: '2. Cliques',
                val: totals.totalClicks.toLocaleString('pt-BR'),
                sub: `CTR ${totals.avgCtr.toFixed(2)}%`,
                width: '72%',
                color: 'bg-blue-500',
              },
              {
                label: '3. Visitas GA4',
                val: totals.totalSessions.toLocaleString('pt-BR'),
                sub: totals.connectRate > 0 ? `${totals.connectRate.toFixed(0)}% chegaram` : 'No site',
                width: '54%',
                color: 'bg-sky-400',
              },
              {
                label: '4. Leads / Conv.',
                val: totals.totalConversions.toLocaleString('pt-BR'),
                sub: `${totals.convRate.toFixed(1)}% dos cliques`,
                width: '36%',
                color: 'bg-emerald-500',
              },
            ].map((step) => (
              <div
                key={step.label}
                className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-1.5"
              >
                <span className="text-[10px] font-medium text-zinc-400">{step.label}</span>
                <p className="font-mono text-base font-bold text-zinc-100">{step.val}</p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                  <div className={`h-full rounded-full ${step.color}`} style={{ width: step.width }} />
                </div>
                <p className="font-mono text-[10px] text-zinc-500">{step.sub}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5 lg:col-span-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
              Diagnóstico Solo (Ações Rápidas)
            </span>
            <span className="font-mono text-[10px] text-zinc-500">Auto-análise</span>
          </div>
          {soloDiagnostics.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Sincronize Ads/GA4 para gerar recomendações automáticas de negativação, idade campeã e conversão da LP.
            </p>
          ) : (
            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {soloDiagnostics.map((diag, i) => (
                <div
                  key={i}
                  className={`rounded-lg border px-3 py-2 text-[11px] ${
                    diag.severity === 'alta'
                      ? 'border-amber-500/30 bg-amber-500/5 text-amber-100'
                      : diag.severity === 'media'
                        ? 'border-blue-500/25 bg-blue-500/5 text-blue-100'
                        : 'border-emerald-500/25 bg-emerald-500/5 text-emerald-100'
                  }`}
                >
                  <p className="font-semibold flex items-center gap-1.5">
                    {diag.severity === 'alta' && <AlertTriangle className="h-3 w-3 text-amber-400 shrink-0" />}
                    {diag.title}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-300 leading-snug">{diag.action}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Chart 1: Investimento vs Conversões */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Evolução {granularity === 'daily' ? 'Dia a Dia' : 'Mensal'} de Investimento (R$) &amp; Conversões
              </h3>
              <p className="text-xs text-zinc-500">
                Comparativo de verba aplicada vs. leads gerados ({chartSeries.length} ponto(s))
              </p>
            </div>
            <span
              className="h-3 w-3 rounded-full"
              style={{ backgroundColor: brandColor }}
            />
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartSeries}>
                <defs>
                  <linearGradient id="spendGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={brandColor} stopOpacity={0.35} />
                    <stop offset="95%" stopColor={brandColor} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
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
                <Area
                  type="monotone"
                  dataKey="spend"
                  name="Investimento (R$)"
                  stroke={brandColor}
                  fillOpacity={1}
                  fill="url(#spendGradient)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="conversions"
                  name="Conversões"
                  stroke="#10b981"
                  fillOpacity={0.1}
                  fill="#10b981"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Chart 2: Cliques vs Sessões GA4 */}
        <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Tráfego: Cliques nos Anúncios vs. Sessões no Site (GA4)
              </h3>
              <p className="text-xs text-zinc-500">
                Volume de visitantes qualificados chegando na Landing Page
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries}>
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
                  dataKey="clicks"
                  name="Cliques Ads"
                  fill={brandColor}
                  radius={[4, 4, 0, 0]}
                />
                <Bar
                  dataKey="sessions"
                  name="Sessões GA4"
                  fill="#3f3f46"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chart 3: Eficiência CPC vs ROAS */}
      <div className="rounded-xl border border-zinc-800/90 bg-[#111114] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              Eficiência da Operação: CPC Médio (R$) vs. Retorno ROAS (x)
            </h3>
            <p className="text-xs text-zinc-500">
              Quanto menor o CPC e maior o ROAS, maior a lucratividade do cliente
            </p>
          </div>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartSeries}>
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
              <Line
                type="monotone"
                dataKey="roas"
                name="ROAS (x)"
                stroke="#10b981"
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
              <Line
                type="monotone"
                dataKey="cpc"
                name="CPC Médio (R$)"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Historical Monthly / Daily Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111114]">
        <div className="border-b border-zinc-800 px-5 py-3.5 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
            Histórico {granularity === 'daily' ? 'Dia a Dia' : 'Mensal'} Detalhado ({selectedClient?.name})
          </h3>
          <span className="font-mono text-xs text-zinc-500">
            {filteredSnapshots.length} registro(s) exibidos
          </span>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-zinc-800/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                <th className="px-5 py-3">{granularity === 'daily' ? 'Dia' : 'Mês'}</th>
                <th className="px-4 py-3">Canal</th>
                <th className="px-4 py-3">Investimento</th>
                <th className="px-4 py-3">Impressões</th>
                <th className="px-4 py-3">Cliques</th>
                <th className="px-4 py-3">CTR</th>
                <th className="px-4 py-3">Conversões</th>
                <th className="px-4 py-3">Custo/Conv</th>
                <th className="px-4 py-3">CPC Médio</th>
                <th className="px-4 py-3">Sessões (GA4)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 font-mono text-xs">
              {filteredSnapshots.map((snap) => {
                const ctr =
                  snap.impressions > 0 ? (snap.clicks / snap.impressions) * 100 : 0
                const cpl = snap.conversions > 0 ? snap.spend / snap.conversions : 0
                return (
                  <tr key={snap.id} className="hover:bg-zinc-900/60">
                    <td className="px-5 py-3 font-sans font-medium text-zinc-100">
                      {snap.period_label}
                    </td>
                    <td className="px-4 py-3 font-sans text-zinc-400">
                      {snap.source === 'google_ads'
                        ? 'Google Ads'
                        : snap.source === 'meta_ads'
                          ? 'Meta Ads'
                          : 'GA4'}
                    </td>
                    <td className="px-4 py-3 text-zinc-100">{formatBRL(snap.spend)}</td>
                    <td className="px-4 py-3 text-zinc-400">
                      {snap.impressions.toLocaleString('pt-BR')}
                    </td>
                    <td className="px-4 py-3 text-zinc-300">
                      {snap.clicks.toLocaleString('pt-BR')}
                    </td>
                    <td className="px-4 py-3 text-zinc-400">
                      {ctr > 0 ? `${ctr.toFixed(2)}%` : '—'}
                    </td>
                    <td className="px-4 py-3 font-semibold text-emerald-400">
                      {snap.conversions}
                    </td>
                    <td className="px-4 py-3 text-zinc-300">
                      {cpl > 0 ? formatBRLDetailed(cpl) : '—'}
                    </td>
                    <td className="px-4 py-3 text-zinc-300">
                      {formatBRLDetailed(snap.cpc)}
                    </td>
                    <td className="px-4 py-3 text-zinc-300">
                      {snap.sessions.toLocaleString('pt-BR')}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Raio-X Completo Google Ads + Demografia + GA4 */}
      {activeInsights && (
        <div className="overflow-hidden rounded-xl border border-zinc-800/90 bg-[#111114]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 px-5 py-3.5">
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Raio-X 360° Google Ads &amp; GA4 ({activeInsights.period_note || 'Últimos 30 dias'})
              </h3>
              <p className="text-xs text-zinc-500">
                Campanhas, termos pesquisados, palavras-chave, idade, gênero, dispositivos e páginas/canais do site
              </p>
            </div>

            <div className="inline-flex flex-wrap rounded-lg border border-zinc-800 bg-zinc-950 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setInsightTab('campaigns')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  insightTab === 'campaigns'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Layers className="h-3 w-3 text-blue-400" />
                Campanhas ({activeInsights.campaigns.length})
              </button>
              <button
                type="button"
                onClick={() => setInsightTab('terms')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  insightTab === 'terms'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Search className="h-3 w-3 text-emerald-400" />
                Termos ({activeInsights.search_terms.length})
              </button>
              <button
                type="button"
                onClick={() => setInsightTab('keywords')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  insightTab === 'keywords'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Key className="h-3 w-3 text-amber-400" />
                Palavras-chave ({activeInsights.keywords.length})
              </button>
              <button
                type="button"
                onClick={() => setInsightTab('age')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  insightTab === 'age'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Users className="h-3 w-3 text-pink-400" />
                Idade ({activeInsights.age_groups?.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setInsightTab('gender')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  insightTab === 'gender'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Users className="h-3 w-3 text-cyan-400" />
                Gênero ({activeInsights.genders?.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setInsightTab('devices')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  insightTab === 'devices'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Smartphone className="h-3 w-3 text-violet-400" />
                Dispositivos ({activeInsights.devices.length})
              </button>
              <button
                type="button"
                onClick={() => setInsightTab('ga4')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 font-medium ${
                  insightTab === 'ga4'
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Globe className="h-3 w-3 text-sky-400" />
                Páginas &amp; Canais GA4 ({(activeInsights.ga4_pages?.length ?? 0) + (activeInsights.ga4_channels?.length ?? 0)})
              </button>
            </div>
          </div>

          {insightTab === 'campaigns' && (
            <div className="overflow-x-auto">
              {activeInsights.campaigns.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-zinc-500">
                  Nenhuma campanha com impressões no período selecionado.
                </p>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-zinc-800/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3">Campanha</th>
                      <th className="px-4 py-3">Status / Tipo</th>
                      <th className="px-4 py-3">Investimento</th>
                      <th className="px-4 py-3">Impressões</th>
                      <th className="px-4 py-3">Cliques</th>
                      <th className="px-4 py-3">CTR</th>
                      <th className="px-4 py-3">CPC</th>
                      <th className="px-4 py-3">Conv.</th>
                      <th className="px-4 py-3">CPL</th>
                      <th className="px-4 py-3">Parc. Impr.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 font-mono text-xs">
                    {activeInsights.campaigns.map((camp, idx) => (
                      <tr key={idx} className="hover:bg-zinc-900/60">
                        <td className="px-5 py-3 font-sans font-medium text-zinc-100">
                          {camp.name}
                        </td>
                        <td className="px-4 py-3 font-sans text-[11px]">
                          <span
                            className={`mr-1.5 inline-block rounded px-1.5 py-0.5 font-medium ${
                              camp.status === 'ENABLED'
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {camp.status === 'ENABLED' ? 'Ativa' : 'Pausada'}
                          </span>
                          <span className="text-zinc-500">{camp.channel}</span>
                        </td>
                        <td className="px-4 py-3 text-zinc-100">{formatBRL(camp.spend)}</td>
                        <td className="px-4 py-3 text-zinc-400">
                          {camp.impressions.toLocaleString('pt-BR')}
                        </td>
                        <td className="px-4 py-3 text-zinc-300">
                          {camp.clicks.toLocaleString('pt-BR')}
                        </td>
                        <td className="px-4 py-3 text-zinc-300">{camp.ctr.toFixed(2)}%</td>
                        <td className="px-4 py-3 text-zinc-300">
                          {formatBRLDetailed(camp.cpc)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-400">
                          {camp.conversions}
                        </td>
                        <td className="px-4 py-3 text-zinc-200">
                          {camp.cpl > 0 ? formatBRLDetailed(camp.cpl) : '—'}
                        </td>
                        <td className="px-4 py-3 text-blue-300">
                          {camp.impression_share > 0 ? `${camp.impression_share}%` : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {insightTab === 'terms' && (
            <div className="overflow-x-auto">
              {wastedTerms.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800/80 bg-amber-500/5 px-5 py-2.5 text-[11px]">
                  <span className="text-amber-200">
                    {wastedTerms.length} termo(s) com gasto e 0 conversões detectados neste período.
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyNegatives}
                    className="inline-flex items-center gap-1 rounded border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 font-medium text-amber-200 hover:bg-amber-500/25"
                  >
                    {copiedNegatives ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {copiedNegatives ? 'Negativas Copiadas!' : 'Copiar Lista p/ Negativar'}
                  </button>
                </div>
              )}
              {activeInsights.search_terms.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-zinc-500">
                  Nenhum termo de pesquisa registrado neste período.
                </p>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-zinc-800/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3">Termo Pesquisado no Google</th>
                      <th className="px-4 py-3">Campanha</th>
                      <th className="px-4 py-3">Impressões</th>
                      <th className="px-4 py-3">Cliques</th>
                      <th className="px-4 py-3">CTR</th>
                      <th className="px-4 py-3">Investimento</th>
                      <th className="px-4 py-3">Conversões</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 font-mono text-xs">
                    {activeInsights.search_terms.map((t, idx) => (
                      <tr key={idx} className="hover:bg-zinc-900/60">
                        <td className="px-5 py-3 font-sans font-medium text-zinc-100">
                          {t.term}
                        </td>
                        <td className="px-4 py-3 font-sans text-zinc-400">
                          {t.campaign_name}
                        </td>
                        <td className="px-4 py-3 text-zinc-400">
                          {t.impressions.toLocaleString('pt-BR')}
                        </td>
                        <td className="px-4 py-3 text-zinc-300">{t.clicks}</td>
                        <td className="px-4 py-3 text-zinc-400">{t.ctr.toFixed(2)}%</td>
                        <td className="px-4 py-3 text-zinc-100">
                          {formatBRLDetailed(t.spend)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-400">
                          {t.conversions}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {insightTab === 'keywords' && (
            <div className="overflow-x-auto">
              {activeInsights.keywords.length === 0 ? (
                <p className="px-5 py-8 text-center text-xs text-zinc-500">
                  Nenhuma palavra-chave de Pesquisa com cliques neste período.
                </p>
              ) : (
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-zinc-800/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                      <th className="px-5 py-3">Palavra-chave</th>
                      <th className="px-4 py-3">Tipo</th>
                      <th className="px-4 py-3">Campanha</th>
                      <th className="px-4 py-3">Impressões</th>
                      <th className="px-4 py-3">Cliques</th>
                      <th className="px-4 py-3">CTR</th>
                      <th className="px-4 py-3">Investimento</th>
                      <th className="px-4 py-3">Conversões</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/60 font-mono text-xs">
                    {activeInsights.keywords.map((kw, idx) => (
                      <tr key={idx} className="hover:bg-zinc-900/60">
                        <td className="px-5 py-3 font-sans font-medium text-zinc-100">
                          {kw.keyword}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-amber-300">
                          {kw.match_type || '—'}
                        </td>
                        <td className="px-4 py-3 font-sans text-zinc-400">
                          {kw.campaign_name}
                        </td>
                        <td className="px-4 py-3 text-zinc-400">
                          {kw.impressions.toLocaleString('pt-BR')}
                        </td>
                        <td className="px-4 py-3 text-zinc-300">{kw.clicks}</td>
                        <td className="px-4 py-3 text-zinc-400">{kw.ctr.toFixed(2)}%</td>
                        <td className="px-4 py-3 text-zinc-100">
                          {formatBRLDetailed(kw.spend)}
                        </td>
                        <td className="px-4 py-3 font-semibold text-emerald-400">
                          {kw.conversions}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {insightTab === 'age' && (
            <div className="p-5">
              {!activeInsights.age_groups || activeInsights.age_groups.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  Dados de faixa etária não disponíveis para este tipo de campanha/período (clique em Sincronizar Tudo).
                </p>
              ) : (
                <div className="space-y-4">
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={activeInsights.age_groups}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                        <XAxis dataKey="label" stroke="#71717a" fontSize={11} />
                        <YAxis stroke="#71717a" fontSize={11} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#18181b',
                            borderColor: '#27272a',
                            borderRadius: '8px',
                            fontSize: '12px',
                          }}
                        />
                        <Bar dataKey="clicks" name="Cliques" fill={brandColor} radius={[4, 4, 0, 0]} />
                        <Bar dataKey="conversions" name="Conversões" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left">
                      <thead>
                        <tr className="border-b border-zinc-800/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                          <th className="px-4 py-2.5">Faixa Etária</th>
                          <th className="px-4 py-2.5">Part. Cliques</th>
                          <th className="px-4 py-2.5">Impressões</th>
                          <th className="px-4 py-2.5">Cliques</th>
                          <th className="px-4 py-2.5">CTR</th>
                          <th className="px-4 py-2.5">Gasto</th>
                          <th className="px-4 py-2.5">Conv.</th>
                          <th className="px-4 py-2.5">CPL</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60 font-mono text-xs">
                        {activeInsights.age_groups.map((age, idx) => (
                          <tr key={idx} className="hover:bg-zinc-900/60">
                            <td className="px-4 py-2.5 font-sans font-medium text-zinc-100">{age.label}</td>
                            <td className="px-4 py-2.5 text-pink-300">{age.share_pct}%</td>
                            <td className="px-4 py-2.5 text-zinc-400">{age.impressions.toLocaleString('pt-BR')}</td>
                            <td className="px-4 py-2.5 text-zinc-200">{age.clicks}</td>
                            <td className="px-4 py-2.5 text-zinc-400">{age.ctr.toFixed(2)}%</td>
                            <td className="px-4 py-2.5 text-zinc-100">{formatBRLDetailed(age.spend)}</td>
                            <td className="px-4 py-2.5 font-semibold text-emerald-400">{age.conversions}</td>
                            <td className="px-4 py-2.5 text-zinc-300">{age.cpl > 0 ? formatBRLDetailed(age.cpl) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {insightTab === 'gender' && (
            <div className="p-5">
              {!activeInsights.genders || activeInsights.genders.length === 0 ? (
                <p className="py-6 text-center text-xs text-zinc-500">
                  Dados de gênero não disponíveis para este tipo de campanha/período (clique em Sincronizar Tudo).
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {activeInsights.genders.map((g, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-zinc-100">{g.label}</span>
                        <span className="rounded bg-cyan-500/15 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                          {g.share_pct}% cliques
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                        <div className="h-full rounded-full bg-cyan-400" style={{ width: `${Math.min(100, g.share_pct)}%` }} />
                      </div>
                      <div className="grid grid-cols-4 gap-2 pt-1 font-mono text-xs">
                        <div>
                          <p className="text-[10px] text-zinc-500">Cliques</p>
                          <p className="font-semibold text-zinc-100">{g.clicks}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-zinc-500">CTR</p>
                          <p className="font-semibold text-zinc-300">{g.ctr.toFixed(1)}%</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-zinc-500">Gasto</p>
                          <p className="font-semibold text-zinc-100">{formatBRL(g.spend)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] text-zinc-500">Conv.</p>
                          <p className="font-semibold text-emerald-400">{g.conversions}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {insightTab === 'devices' && (
            <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-3">
              {activeInsights.devices.map((dev, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-200">
                      {dev.device === 'MOBILE'
                        ? 'Celular (Mobile)'
                        : dev.device === 'DESKTOP'
                          ? 'Computador (Desktop)'
                          : dev.device === 'TABLET'
                            ? 'Tablet'
                            : dev.device}
                    </span>
                    <span className="rounded bg-blue-500/15 px-2 py-0.5 font-mono text-[11px] text-blue-300">
                      {dev.share_pct}% cliques
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-xs">
                    <div>
                      <p className="text-[10px] text-zinc-500">Cliques</p>
                      <p className="font-semibold text-zinc-100">{dev.clicks}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500">Gasto</p>
                      <p className="font-semibold text-zinc-100">{formatBRL(dev.spend)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-zinc-500">Conv.</p>
                      <p className="font-semibold text-emerald-400">{dev.conversions}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {insightTab === 'ga4' && (
            <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12">
              <div className="lg:col-span-5 space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Origens de Tráfego (Canais GA4)
                </h4>
                {!activeInsights.ga4_channels || activeInsights.ga4_channels.length === 0 ? (
                  <p className="text-xs text-zinc-500">Sem dados de canais GA4 para este cliente.</p>
                ) : (
                  <div className="space-y-2">
                    {activeInsights.ga4_channels.map((ch, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-zinc-200">{ch.channel}</span>
                          <span className="font-mono text-sky-300">
                            {ch.sessions} sessões ({ch.share_pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-900">
                          <div className="h-full rounded-full bg-sky-400" style={{ width: `${Math.min(100, ch.share_pct)}%` }} />
                        </div>
                        <p className="font-mono text-[10px] text-emerald-400">
                          {ch.conversions} conversão(ões) atribuída(s)
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="lg:col-span-7 space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Páginas Mais Acessadas no Site (GA4)
                </h4>
                {!activeInsights.ga4_pages || activeInsights.ga4_pages.length === 0 ? (
                  <p className="text-xs text-zinc-500">Sem páginas GA4 registradas neste período.</p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-zinc-800">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-zinc-800 bg-zinc-950 text-[10px] uppercase tracking-wider text-zinc-500">
                          <th className="px-3.5 py-2.5">Página (URL)</th>
                          <th className="px-3.5 py-2.5">Visualizações</th>
                          <th className="px-3.5 py-2.5">Sessões</th>
                          <th className="px-3.5 py-2.5">Conversões</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/60 font-mono">
                        {activeInsights.ga4_pages.map((pg, idx) => (
                          <tr key={idx} className="hover:bg-zinc-900/50">
                            <td className="px-3.5 py-2 font-sans text-zinc-200 truncate max-w-[260px]">
                              {pg.page_path}
                            </td>
                            <td className="px-3.5 py-2 text-zinc-400">{pg.views.toLocaleString('pt-BR')}</td>
                            <td className="px-3.5 py-2 text-zinc-200">{pg.sessions.toLocaleString('pt-BR')}</td>
                            <td className="px-3.5 py-2 font-semibold text-emerald-400">{pg.conversions}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
